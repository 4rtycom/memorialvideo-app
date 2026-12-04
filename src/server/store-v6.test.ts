import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ShardBackend } from './store-shards';

/** Wraps the real local-file backend and records every key read and written. */
async function countingBackend() {
  const shards = await import('./store-shards');
  shards.setShardBackendForTests(null);
  const real = await shards.shardBackend();
  const log = { gets: [] as string[], puts: [] as string[], dels: [] as string[] };
  const backend: ShardBackend = {
    kind: real.kind,
    async get(keys) {
      log.gets.push(...keys);
      return real.get(keys);
    },
    async put(entries) {
      log.puts.push(...entries.map(([key]) => key));
      return real.put(entries);
    },
    async del(keys) {
      log.dels.push(...keys);
      return real.del(keys);
    },
  };
  shards.setShardBackendForTests(backend);
  const reset = () => {
    log.gets.length = 0;
    log.puts.length = 0;
    log.dels.length = 0;
  };
  return { log, reset };
}

describe('store v6: one record per tribute', () => {
  let cwd: string;
  let dataRoot: string;

  beforeEach(() => {
    dataRoot = mkdtempSync(path.join(tmpdir(), 'mv-store-v6-'));
    cwd = process.cwd();
    process.chdir(dataRoot);
    vi.resetModules();
    process.env.APP_ENV = 'local';
    process.env.NEXT_PUBLIC_APP_URL = 'http://127.0.0.1:3002';
    delete process.env.DATABASE_URL;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  });

  afterEach(async () => {
    const shards = await import('./store-shards');
    shards.setShardBackendForTests(null);
    vi.restoreAllMocks();
    process.chdir(cwd);
    rmSync(dataRoot, { recursive: true, force: true });
    vi.resetModules();
  });

  it('migrates a v5 document once and leaves it as a backup', async () => {
    const store = await import('./store');
    // Build a v5 document with the old code path's shape.
    const first = await store.createTribute({ displayName: 'Ada Lovelace' });
    const second = await store.createTribute({ displayName: 'Grace Hopper' });
    const v6Dir = path.join(dataRoot, '.data', 'store-v6');
    const records = Object.fromEntries(
      [first, second].map((t) => [
        t.publicId,
        JSON.parse(readFileSync(path.join(v6Dir, `t_${t.publicId}.json`), 'utf8')),
      ]),
    );
    rmSync(v6Dir, { recursive: true, force: true });
    mkdirSync(path.join(dataRoot, '.data'), { recursive: true });
    const legacyPath = path.join(dataRoot, '.data', 'creator-store.json');
    writeFileSync(
      legacyPath,
      JSON.stringify({ version: 5, tributes: records, guestSessions: {}, orders: {}, paymentEvents: {}, accounts: {} }),
    );

    vi.resetModules();
    const fresh = await import('./store');
    expect((await fresh.getTribute(first.publicId))?.displayName).toBe('Ada Lovelace');
    expect((await fresh.getTribute(second.publicId))?.displayName).toBe('Grace Hopper');
    expect(existsSync(path.join(v6Dir, 'meta.json'))).toBe(true);
    expect(existsSync(path.join(v6Dir, `t_${first.publicId}.json`))).toBe(true);
    expect(existsSync(legacyPath)).toBe(true);
    const meta = JSON.parse(readFileSync(path.join(v6Dir, 'meta.json'), 'utf8'));
    expect(Object.keys(meta.index).sort()).toEqual([first.publicId, second.publicId].sort());
  });

  it('reads and writes only the tribute a change touches', async () => {
    const store = await import('./store');
    const tributes = [];
    for (let i = 0; i < 5; i += 1) tributes.push(await store.createTribute({ displayName: `Person ${i}` }));
    const { log, reset } = await countingBackend();

    reset();
    const target = tributes[2]!;
    await store.updateTribute(target.publicId, { about: 'Loved gardening' });
    const tributeReads = log.gets.filter((key) => key.startsWith('t:'));
    expect(tributeReads).toEqual([`t:${target.publicId}`]);
    expect(log.puts.filter((key) => key.startsWith('t:'))).toEqual([`t:${target.publicId}`]);

    reset();
    expect((await store.getTribute(tributes[4]!.publicId))?.displayName).toBe('Person 4');
    expect(log.gets.filter((key) => key.startsWith('t:'))).toEqual([`t:${tributes[4]!.publicId}`]);
    expect(log.puts).toEqual([]);
  });

  it('finds invitations and private shares through the index', async () => {
    const store = await import('./store');
    const others = [];
    for (let i = 0; i < 4; i += 1) others.push(await store.createTribute({ displayName: `Other ${i}` }));
    const target = await store.createTribute({ displayName: 'Invite Target' });
    const tokenHash = 'a'.repeat(64);
    await store.persistContributorInvite(target.publicId, {
      id: 'inv_0123456789ab',
      tokenHash,
      label: 'Family',
      scope: 'upload_only',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    } as never);
    const { log, reset } = await countingBackend();
    reset();
    const found = await store.findInviteByTokenHash(tokenHash);
    expect(found?.tribute.publicId).toBe(target.publicId);
    expect(log.gets.filter((key) => key.startsWith('t:'))).toEqual([`t:${target.publicId}`]);
    expect(await store.findInviteByTokenHash('b'.repeat(64))).toBeNull();
  });

  it('deletes a tribute record and its index entry', async () => {
    const store = await import('./store');
    const keep = await store.createTribute({ displayName: 'Keep' });
    const gone = await store.createTribute({ displayName: 'Gone' });
    await store.deleteTribute(gone.publicId);
    const v6Dir = path.join(dataRoot, '.data', 'store-v6');
    expect(existsSync(path.join(v6Dir, `t_${gone.publicId}.json`))).toBe(false);
    expect(existsSync(path.join(v6Dir, `t_${keep.publicId}.json`))).toBe(true);
    const meta = JSON.parse(readFileSync(path.join(v6Dir, 'meta.json'), 'utf8'));
    expect(Object.keys(meta.index)).toEqual([keep.publicId]);
    expect(await store.getTribute(gone.publicId)).toBeNull();
  });

  it('keeps concurrent changes to different tributes', async () => {
    const store = await import('./store');
    const a = await store.createTribute({ displayName: 'A' });
    const b = await store.createTribute({ displayName: 'B' });
    await Promise.all([
      ...Array.from({ length: 6 }, (_, i) => store.addMemory(a.publicId, { title: `a${i}`, alreadyReady: true })),
      ...Array.from({ length: 6 }, (_, i) => store.addMemory(b.publicId, { title: `b${i}`, alreadyReady: true })),
    ]);
    expect((await store.getTribute(a.publicId))?.memories).toHaveLength(6);
    expect((await store.getTribute(b.publicId))?.memories).toHaveLength(6);
  });

  it('loses nothing when many memorials, accounts and new memorials change at once', async () => {
    const accounts = await import('./accounts');
    const store = await import('./store');
    const tributes = [];
    for (let i = 0; i < 6; i += 1) tributes.push(await store.createTribute({ displayName: `T${i}` }));
    const created = await Promise.all([
      ...tributes.flatMap((t) =>
        Array.from({ length: 5 }, (_, m) => store.addMemory(t.publicId, { title: `${t.publicId}-${m}`, alreadyReady: true })),
      ),
      ...Array.from({ length: 4 }, (_, i) => accounts.registerAccount(`stress${i}@example.com`, 'a long enough password')),
      ...Array.from({ length: 4 }, (_, i) => store.createTribute({ displayName: `New ${i}` })),
      ...tributes.map((t) => store.updateTribute(t.publicId, { about: `about ${t.publicId}` })),
    ]);
    expect(created.every(Boolean)).toBe(true);
    for (const t of tributes) {
      const saved = await store.getTribute(t.publicId);
      expect(saved?.memories).toHaveLength(5);
      expect(saved?.about).toBe(`about ${t.publicId}`);
    }
    const all = await store.loadCreatorStore({ tributes: 'all' });
    expect(Object.keys(all.tributes)).toHaveLength(10);
    expect(Object.keys(all.accounts)).toHaveLength(4);
  });

  it('keeps accounts written by one request when another changes a tribute', async () => {
    const accounts = await import('./accounts');
    const store = await import('./store');
    const tribute = await store.createTribute({ displayName: 'Shared meta' });
    const stale = await store.loadCreatorStore({ tributes: [tribute.publicId] });
    const created = await accounts.registerAccount('family@example.com', 'a-long-enough-password-1');
    expect(created.ok).toBe(true);
    stale.tributes[tribute.publicId] = { ...stale.tributes[tribute.publicId]!, about: 'Edited' };
    await store.saveCreatorStore(stale);
    const after = await store.loadCreatorStore({ tributes: [] });
    expect(Object.keys(after.accounts)).toHaveLength(1);
    expect((await store.getTribute(tribute.publicId))?.about).toBe('Edited');
  });

  it('works against Upstash commands (MGET / MSET / DEL)', async () => {
    const { fakeUpstash } = await import('./fake-upstash.testutil');
    const upstash = fakeUpstash();
    const redis = upstash.redis;
    vi.spyOn(globalThis, 'fetch').mockImplementation(upstash.handle);
    process.env.KV_REST_API_URL = 'https://kv.example.test';
    process.env.KV_REST_API_TOKEN = 'token';
    const persistence = await import('./persistence');
    persistence.resetPersistenceCacheForTests();
    // A v5 document in KV migrates too.
    redis.set(
      'mv:creator:store:v5',
      JSON.stringify({ version: 5, tributes: {}, guestSessions: {}, orders: {}, paymentEvents: {}, accounts: {} }),
    );
    const store = await import('./store');
    const created = await store.createTribute({ displayName: 'Cloud Person' });
    await store.updateTribute(created.publicId, { about: 'Stored in Redis' });
    expect(redis.has(`mv:creator:v6:t:${created.publicId}`)).toBe(true);
    expect(redis.has('mv:creator:v6:meta')).toBe(true);
    expect((await store.getTribute(created.publicId))?.about).toBe('Stored in Redis');
    await store.deleteTribute(created.publicId);
    expect(redis.has(`mv:creator:v6:t:${created.publicId}`)).toBe(false);
    // Every lock was released again.
    expect([...redis.keys()].filter((key) => key.startsWith('mv:store:lock'))).toEqual([]);
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    persistence.resetPersistenceCacheForTests();
  });
});
