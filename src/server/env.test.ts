import { describe, expect, it } from 'vitest';
import { defaultAppUrl } from './env';

describe('defaultAppUrl', () => {
  it('prefers the explicit URL', () => {
    expect(defaultAppUrl({ NEXT_PUBLIC_APP_URL: 'https://x.nl', VERCEL_URL: 'a.vercel.app' } as never)).toBe('https://x.nl');
  });
  it('uses the production host on Vercel production', () => {
    expect(
      defaultAppUrl({ VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'memorialvideo.app', VERCEL_URL: 'd.vercel.app' } as never),
    ).toBe('https://memorialvideo.app');
  });
  it('uses the deployment host on previews', () => {
    expect(defaultAppUrl({ VERCEL_ENV: 'preview', VERCEL_URL: 'd.vercel.app' } as never)).toBe('https://d.vercel.app');
  });
  it('falls back to localhost for local dev', () => {
    expect(defaultAppUrl({} as never)).toBe('http://127.0.0.1:3002');
  });
});
