import { describe, expect, it } from 'vitest';

describe('/api/health/storage', () => {
  it('reports only whether the store is writable, without the launch report', async () => {
    const route = await import('../app/api/health/storage/route');
    const response = await route.GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(['persistenceWritable']);
    expect(typeof body.persistenceWritable).toBe('boolean');
  });
});
