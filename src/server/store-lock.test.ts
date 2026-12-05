import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('store changes are serialised', () => {
  let cwd: string;
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'mv-lock-'));
    cwd = process.cwd();
    process.chdir(root);
    vi.resetModules();
    process.env.APP_ENV = 'local';
    delete process.env.DATABASE_URL;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
    vi.resetModules();
  });

  it('keeps every one of ten accounts registered at the same time', async () => {
    const accounts = await import('./accounts');
    const store = await import('./store');
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => accounts.registerAccount(`user${i}@example.com`, 'a long enough password')),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    const saved = await store.loadCreatorStore();
    expect(Object.keys(saved.accounts)).toHaveLength(10);
  });

  it('is re-entrant and survives a failing change', async () => {
    const { withStoreLock } = await import('./store-lock');
    const order: string[] = [];
    await expect(withStoreLock(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await withStoreLock(async () => {
      order.push('outer');
      await withStoreLock(async () => { order.push('inner'); });
    });
    expect(order).toEqual(['outer', 'inner']);
  });

  it('takes and releases Redis locks when the store lives in Redis', async () => {
    process.env.KV_REST_API_URL = 'https://kv.example.test';
    process.env.KV_REST_API_TOKEN = 'token-token-token';
    vi.resetModules();
    const { fakeUpstash } = await import('./fake-upstash.testutil');
    const upstash = fakeUpstash();
    vi.stubGlobal('fetch', upstash.handle);
    const { withStoreLock, tributeLock } = await import('./store-lock');
    expect(await withStoreLock(async () => 42)).toBe(42);
    expect(upstash.commands).toEqual(['EVAL:global', 'EVAL:release']);
    upstash.commands.length = 0;
    expect(await withStoreLock(async () => 7, [tributeLock('mv_a')])).toBe(7);
    expect(upstash.commands).toEqual(['EVAL:keyed', 'EVAL:release']);
    expect(upstash.redis.size).toBe(0);
  });

  it('lets changes to different memorials run side by side', async () => {
    const { withStoreLock, tributeLock } = await import('./store-lock');
    const events: string[] = [];
    let releaseA!: () => void;
    const gateA = new Promise<void>((resolve) => (releaseA = resolve));
    const a = withStoreLock(async () => {
      events.push('a:start');
      await gateA;
      events.push('a:end');
    }, [tributeLock('mv_a')]);
    const b = withStoreLock(async () => {
      events.push('b:start');
    }, [tributeLock('mv_b')]);
    await b;
    expect(events).toEqual(['a:start', 'b:start']);
    releaseA();
    await a;
  });

  it('runs changes to the same memorial one after another', async () => {
    const { withStoreLock, tributeLock } = await import('./store-lock');
    const events: string[] = [];
    const run = (name: string) =>
      withStoreLock(async () => {
        events.push(`${name}:start`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        events.push(`${name}:end`);
      }, [tributeLock('mv_same')]);
    await Promise.all([run('1'), run('2')]);
    expect(events).toEqual(['1:start', '1:end', '2:start', '2:end']);
  });

  it('makes the global lock wait for keyed changes, and keyed changes wait for it', async () => {
    const { withStoreLock, tributeLock } = await import('./store-lock');
    const events: string[] = [];
    let releaseA!: () => void;
    const gateA = new Promise<void>((resolve) => (releaseA = resolve));
    const a = withStoreLock(async () => {
      events.push('a:start');
      await gateA;
      events.push('a:end');
    }, [tributeLock('mv_a')]);
    const global = withStoreLock(async () => {
      events.push('global');
    });
    const b = withStoreLock(async () => {
      events.push('b');
    }, [tributeLock('mv_b')]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(events).toEqual(['a:start']);
    releaseA();
    await Promise.all([a, global, b]);
    expect(events).toEqual(['a:start', 'a:end', 'global', 'b']);
  });

  it('lets a nested change add a lock name, and refuses an upgrade to the global lock', async () => {
    const { withStoreLock, tributeLock } = await import('./store-lock');
    const order: string[] = [];
    await withStoreLock(async () => {
      await withStoreLock(async () => {
        order.push('meta');
      }, ['meta']);
      await expect(withStoreLock(async () => undefined)).rejects.toThrow('store_lock_upgrade');
    }, [tributeLock('mv_a')]);
    expect(order).toEqual(['meta']);
  });
});
