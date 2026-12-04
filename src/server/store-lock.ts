import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import { kvCommand, resolvePersistence } from './persistence';

/**
 * Store changes are read → modify → write. Two overlapping changes to the same
 * record would overwrite each other, so they run one after another.
 *
 * Locks are named:
 *  - a keyed lock (`t:<publicId>`, `orders`, `accounts`, `meta`, …) only waits for
 *    changes holding the same name, so families working on different memorials
 *    never wait for each other;
 *  - the global lock (no names) waits for every keyed lock and blocks them all. It is
 *    for the few changes that cannot name their records up front (payment webhooks,
 *    migration, fixtures).
 *
 * Inside one process a scheduler queues waiters. Across serverless instances the same
 * rules hold in Redis/KV through atomic Lua scripts, when the store lives there.
 * Locks are re-entrant: a change holding a lock may call another change; names it does
 * not hold yet are added for the inner call.
 */
export const GLOBAL_LOCK_KEY = 'mv:store:lock';
export const KEYED_LOCK_PREFIX = 'mv:store:lock:k:';
const LOCK_TTL_MS = 30_000;
const LOCK_WAIT_MS = 25_000;

/** KEYS[1] = global lock, KEYS[2..] = keyed locks. ARGV = token, ttl ms, skipGlobal ('1' for nested). */
export const ACQUIRE_KEYED_SCRIPT = [
  "if ARGV[3] ~= '1' and redis.call('exists', KEYS[1]) == 1 then return 0 end",
  "for i = 2, #KEYS do if redis.call('exists', KEYS[i]) == 1 then return 0 end end",
  "for i = 2, #KEYS do redis.call('set', KEYS[i], ARGV[1], 'PX', ARGV[2]) end",
  'return 1',
].join('\n');

/**
 * KEYS[1] = global lock. ARGV = token, ttl ms, keyed-lock pattern.
 * Returns -1 when someone else holds the global lock, otherwise takes (or keeps) it
 * and returns how many keyed locks are still held; the caller waits for 0.
 */
export const ACQUIRE_GLOBAL_SCRIPT = [
  "local current = redis.call('get', KEYS[1])",
  'if current and current ~= ARGV[1] then return -1 end',
  "redis.call('set', KEYS[1], ARGV[1], 'PX', ARGV[2])",
  "return #redis.call('keys', ARGV[3])",
].join('\n');

/** KEYS = locks to release when they still carry ARGV[1]. */
export const RELEASE_SCRIPT = [
  'local released = 0',
  "for i = 1, #KEYS do if redis.call('get', KEYS[i]) == ARGV[1] then redis.call('del', KEYS[i]); released = released + 1 end end",
  'return released',
].join('\n');

type Held = { global: boolean; keys: ReadonlySet<string> };
const holding = new AsyncLocalStorage<Held>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoff(): Promise<void> {
  return sleep(30 + Math.floor(Math.random() * 60));
}

// ---------------------------------------------------------------- in-process scheduler

type Waiter = { global: boolean; keys: readonly string[]; nested: boolean; start: () => void };
let globalActive = false;
const activeKeys = new Map<string, number>();
const queue: Waiter[] = [];

function canStart(waiter: Waiter, globalAhead: boolean): boolean {
  if (globalActive) return false;
  if (waiter.global) return activeKeys.size === 0;
  // A waiting global change goes first, except for nested calls (their outer change
  // already holds keys the global change waits for).
  if (globalAhead && !waiter.nested) return false;
  return waiter.keys.every((key) => !activeKeys.has(key));
}

function pump(): void {
  let globalAhead = false;
  for (let i = 0; i < queue.length; ) {
    const waiter = queue[i]!;
    if (canStart(waiter, globalAhead)) {
      queue.splice(i, 1);
      if (waiter.global) globalActive = true;
      for (const key of waiter.keys) activeKeys.set(key, (activeKeys.get(key) ?? 0) + 1);
      waiter.start();
      if (waiter.global) return;
      continue;
    }
    if (waiter.global) globalAhead = true;
    i += 1;
  }
}

function acquireLocal(global: boolean, keys: readonly string[], nested: boolean): Promise<() => void> {
  return new Promise((resolve) => {
    queue.push({
      global,
      keys,
      nested,
      start: () =>
        resolve(() => {
          if (global) globalActive = false;
          for (const key of keys) {
            const left = (activeKeys.get(key) ?? 1) - 1;
            if (left <= 0) activeKeys.delete(key);
            else activeKeys.set(key, left);
          }
          pump();
        }),
    });
    pump();
  });
}

// ---------------------------------------------------------------- Redis / KV

async function usesRemoteLock(): Promise<boolean> {
  try {
    return (await resolvePersistence()).kind === 'vercel_kv';
  } catch {
    return false;
  }
}

async function releaseRemote(lockKeys: string[], token: string): Promise<void> {
  try {
    await kvCommand(['EVAL', RELEASE_SCRIPT, lockKeys.length, ...lockKeys, token]);
  } catch {
    // The locks expire on their own after LOCK_TTL_MS.
  }
}

async function acquireRemoteKeyed(keys: readonly string[], nested: boolean): Promise<() => Promise<void>> {
  const token = randomBytes(12).toString('hex');
  const lockKeys = keys.map((key) => KEYED_LOCK_PREFIX + key);
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    const result = await kvCommand([
      'EVAL',
      ACQUIRE_KEYED_SCRIPT,
      lockKeys.length + 1,
      GLOBAL_LOCK_KEY,
      ...lockKeys,
      token,
      LOCK_TTL_MS,
      nested ? '1' : '0',
    ]);
    if (Number(result) === 1) return () => releaseRemote(lockKeys, token);
    if (Date.now() > deadline) throw new Error('store_lock_timeout');
    await backoff();
  }
}

async function acquireRemoteGlobal(): Promise<() => Promise<void>> {
  const token = randomBytes(12).toString('hex');
  const deadline = Date.now() + LOCK_WAIT_MS;
  let taken = false;
  for (;;) {
    const result = Number(
      await kvCommand(['EVAL', ACQUIRE_GLOBAL_SCRIPT, 1, GLOBAL_LOCK_KEY, token, LOCK_TTL_MS, `${KEYED_LOCK_PREFIX}*`]),
    );
    if (result >= 0) taken = true;
    if (result === 0) return () => releaseRemote([GLOBAL_LOCK_KEY], token);
    if (Date.now() > deadline) {
      if (taken) await releaseRemote([GLOBAL_LOCK_KEY], token);
      throw new Error('store_lock_timeout');
    }
    await backoff();
  }
}

// ---------------------------------------------------------------- public API

async function runWith<T>(global: boolean, keys: readonly string[], held: Held | undefined, fn: () => Promise<T>): Promise<T> {
  const nested = held !== undefined;
  const releaseLocal = await acquireLocal(global, keys, nested);
  let releaseRemote: (() => Promise<void>) | null = null;
  try {
    if (await usesRemoteLock()) {
      releaseRemote = global ? await acquireRemoteGlobal() : await acquireRemoteKeyed(keys, nested);
    }
    const next: Held = {
      global: global || (held?.global ?? false),
      keys: new Set([...(held?.keys ?? []), ...keys]),
    };
    return await holding.run(next, fn);
  } finally {
    if (releaseRemote) await releaseRemote();
    releaseLocal();
  }
}

/**
 * Run a store change under a lock.
 * @param keys Lock names (e.g. `tributeLock(publicId)`, `'orders'`). Omit for the global lock.
 */
export function withStoreLock<T>(fn: () => Promise<T>, keys?: readonly string[]): Promise<T> {
  const held = holding.getStore();
  const global = keys === undefined;
  if (held?.global) return fn();
  if (global) {
    if (held) {
      // Taking the global lock while holding keyed locks would wait for ourselves.
      return Promise.reject(new Error('store_lock_upgrade'));
    }
    return runWith(true, [], undefined, fn);
  }
  const missing = [...new Set(keys)].filter((key) => !held?.keys.has(key)).sort();
  if (missing.length === 0) return fn();
  return runWith(false, missing, held, fn);
}

/** Lock name for one memorial. */
export function tributeLock(publicId: string): string {
  return `t:${publicId}`;
}

/** Test hook: what this process currently holds or waits for. */
export function storeLockStateForTests(): { globalActive: boolean; activeKeys: string[]; waiting: number } {
  return { globalActive, activeKeys: [...activeKeys.keys()], waiting: queue.length };
}
