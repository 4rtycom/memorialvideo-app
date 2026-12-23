import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { kvCommand, PersistenceUnavailableError, resolvePersistence } from './persistence';

/**
 * Keyed records for the creator store (store v6).
 *
 * v5 kept every tribute in one document that was read and rewritten in full on
 * every change. v6 keeps one small `meta` record (accounts, orders, payment
 * events, guest sessions and an index of tributes) and one record per tribute,
 * so a request reads and writes only what it touches.
 *
 * Keys: `meta` and `t:<publicId>`. Each backend maps them to its own naming.
 */
export type ShardBackend = {
  readonly kind: 'local_file' | 'vercel_kv' | 'database';
  get(keys: readonly string[]): Promise<Map<string, string>>;
  put(entries: ReadonlyArray<readonly [string, string]>): Promise<void>;
  del(keys: readonly string[]): Promise<void>;
};

export const META_KEY = 'meta';
export function tributeKey(publicId: string): string {
  return `t:${publicId}`;
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/* ---------- Upstash / Vercel KV ---------- */

const KV_PREFIX = 'mv:creator:v6:';

const kvBackend: ShardBackend = {
  kind: 'vercel_kv',
  async get(keys) {
    const out = new Map<string, string>();
    for (const part of chunks(keys, 100)) {
      if (part.length === 0) continue;
      const result = (await kvCommand(['MGET', ...part.map((key) => KV_PREFIX + key)])) as unknown[];
      part.forEach((key, i) => {
        const value = Array.isArray(result) ? result[i] : null;
        if (typeof value === 'string') out.set(key, value);
      });
    }
    return out;
  },
  async put(entries) {
    // Small batches keep each request well under Upstash's request size limit.
    for (const part of chunks(entries, 8)) {
      if (part.length === 0) continue;
      await kvCommand(['MSET', ...part.flatMap(([key, value]) => [KV_PREFIX + key, value])]);
    }
  },
  async del(keys) {
    for (const part of chunks(keys, 100)) {
      if (part.length === 0) continue;
      await kvCommand(['DEL', ...part.map((key) => KV_PREFIX + key)]);
    }
  },
};

/* ---------- PostgreSQL (creator_store table, one row per key) ---------- */

const SQL_PREFIX = 'v6:';

async function sqlBackend(): Promise<ShardBackend> {
  const { sqlQuery, ensureCreatorStoreSchema } = await import('./sql-store');
  return {
    kind: 'database',
    async get(keys) {
      const out = new Map<string, string>();
      if (keys.length === 0) return out;
      await ensureCreatorStoreSchema();
      for (const part of chunks(keys, 200)) {
        const rows = await sqlQuery(`select id, document from creator_store where id = any($1)`, [
          part.map((key) => SQL_PREFIX + key),
        ]);
        for (const row of rows) {
          if (typeof row.id === 'string' && typeof row.document === 'string') {
            out.set(row.id.slice(SQL_PREFIX.length), row.document);
          }
        }
      }
      return out;
    },
    async put(entries) {
      if (entries.length === 0) return;
      await ensureCreatorStoreSchema();
      for (const [key, value] of entries) {
        await sqlQuery(
          `insert into creator_store (id, document, updated_at)
           values ($1, $2, now())
           on conflict (id) do update
             set document = excluded.document,
                 updated_at = now()`,
          [SQL_PREFIX + key, value],
        );
      }
    },
    async del(keys) {
      if (keys.length === 0) return;
      await ensureCreatorStoreSchema();
      await sqlQuery(`delete from creator_store where id = any($1)`, [keys.map((key) => SQL_PREFIX + key)]);
    },
  };
}

/* ---------- Local files (.data/store-v6) ---------- */

export function localShardDir(): string {
  return path.join(process.cwd(), '.data', 'store-v6');
}

function localFile(key: string): string {
  // Keys are `meta` or `t:mv_<hex>`; keep file names portable.
  return path.join(localShardDir(), `${key.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
}

const fileBackend: ShardBackend = {
  kind: 'local_file',
  async get(keys) {
    const out = new Map<string, string>();
    await Promise.all(
      keys.map(async (key) => {
        try {
          out.set(key, await readFile(localFile(key), 'utf8'));
        } catch {
          // Missing record.
        }
      }),
    );
    return out;
  },
  async put(entries) {
    if (entries.length === 0) return;
    try {
      await mkdir(localShardDir(), { recursive: true });
      for (const [key, value] of entries) {
        const target = localFile(key);
        const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
        await writeFile(tmp, value, 'utf8');
        await rename(tmp, target);
      }
    } catch {
      throw new PersistenceUnavailableError('Local file persistence is not writable on this host.', {
        kind: 'unavailable',
        xb012: true,
      });
    }
  },
  async del(keys) {
    await Promise.all(keys.map((key) => unlink(localFile(key)).catch(() => undefined)));
  },
};

let backendOverride: ShardBackend | null = null;

/** Tests inject a counting or failing backend. */
export function setShardBackendForTests(backend: ShardBackend | null): void {
  backendOverride = backend;
}

export async function shardBackend(): Promise<ShardBackend> {
  if (backendOverride) return backendOverride;
  const persistence = await resolvePersistence();
  if (persistence.kind === 'database') {
    if (!persistence.writable) {
      throw new PersistenceUnavailableError('Durable tribute persistence is unavailable on this host.', {
        kind: 'database',
        xb012: persistence.xb012Persistence,
      });
    }
    return sqlBackend();
  }
  if (persistence.kind === 'vercel_kv') return kvBackend;
  if (persistence.kind === 'local_file') return fileBackend;
  throw new PersistenceUnavailableError('Durable tribute persistence is unavailable on this host.', {
    kind: persistence.kind,
    xb012: persistence.xb012Persistence,
  });
}
