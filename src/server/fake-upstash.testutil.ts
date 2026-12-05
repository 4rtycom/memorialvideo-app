import { ACQUIRE_GLOBAL_SCRIPT, ACQUIRE_KEYED_SCRIPT, RELEASE_SCRIPT } from './store-lock';

/**
 * A tiny in-memory Upstash REST server for tests: the commands the store and the
 * store lock send, including the lock scripts (emulated, not run as Lua).
 */
export function fakeUpstash() {
  const redis = new Map<string, string>();
  const commands: string[] = [];

  function evalScript(script: string, keys: string[], argv: string[]): unknown {
    if (script === ACQUIRE_KEYED_SCRIPT) {
      const [globalKey, ...lockKeys] = keys;
      if (argv[2] !== '1' && redis.has(globalKey!)) return 0;
      if (lockKeys.some((key) => redis.has(key))) return 0;
      for (const key of lockKeys) redis.set(key, argv[0]!);
      return 1;
    }
    if (script === ACQUIRE_GLOBAL_SCRIPT) {
      const current = redis.get(keys[0]!);
      if (current && current !== argv[0]) return -1;
      redis.set(keys[0]!, argv[0]!);
      const prefix = argv[2]!.replace(/\*$/, '');
      return [...redis.keys()].filter((key) => key.startsWith(prefix)).length;
    }
    if (script === RELEASE_SCRIPT) {
      let released = 0;
      for (const key of keys) {
        if (redis.get(key) === argv[0]) {
          redis.delete(key);
          released += 1;
        }
      }
      return released;
    }
    throw new Error('unknown script');
  }

  async function handle(_url: unknown, init?: RequestInit): Promise<Response> {
    const command = (JSON.parse(String(init?.body)) as unknown[]).map(String);
    const [name, ...args] = command;
    const op = name!.toUpperCase();
    commands.push(op === 'EVAL' ? `EVAL:${scriptName(args[0]!)}` : op);
    let result: unknown = null;
    switch (op) {
      case 'GET':
        result = redis.get(args[0]!) ?? null;
        break;
      case 'SET':
        if (args.includes('NX') && redis.has(args[0]!)) result = null;
        else {
          redis.set(args[0]!, args[1]!);
          result = 'OK';
        }
        break;
      case 'MGET':
        result = args.map((key) => redis.get(key) ?? null);
        break;
      case 'MSET':
        for (let i = 0; i < args.length; i += 2) redis.set(args[i]!, args[i + 1]!);
        result = 'OK';
        break;
      case 'DEL':
        for (const key of args) redis.delete(key);
        result = args.length;
        break;
      case 'EVAL': {
        const count = Number(args[1]);
        result = evalScript(args[0]!, args.slice(2, 2 + count), args.slice(2 + count));
        break;
      }
      default:
        result = null;
    }
    return new Response(JSON.stringify({ result }), { status: 200 });
  }

  return { redis, commands, handle };
}

function scriptName(script: string): string {
  if (script === ACQUIRE_KEYED_SCRIPT) return 'keyed';
  if (script === ACQUIRE_GLOBAL_SCRIPT) return 'global';
  if (script === RELEASE_SCRIPT) return 'release';
  return 'other';
}
