import { NextResponse } from 'next/server';

import { searchSongs, storeCountryForLocale } from '@/server/music-search';
import { allowRequest, clientKey } from '@/server/rate-limit';
import { loadActiveTribute } from '@/server/session';

export const runtime = 'nodejs';

function json(body: unknown, status = 200, cacheSeconds = 0) {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': cacheSeconds > 0 ? `private, max-age=${cacheSeconds}` : 'no-store',
    },
  });
}

/**
 * Search songs for the Music Director (Apple Music catalogue, reference only).
 * Only for a signed-in family with an active tribute, so it is not an open proxy.
 */
export async function GET(request: Request) {
  const tribute = await loadActiveTribute();
  if (!tribute) {
    return json({ error: 'no_active_tribute' }, 404);
  }
  if (!allowRequest(`music-search:${clientKey(request)}`, 40)) {
    return json({ error: 'rate_limited' }, 429);
  }
  const query = new URL(request.url).searchParams.get('q') ?? '';
  const outcome = await searchSongs({
    query,
    country: storeCountryForLocale(tribute.locale),
  });
  if (!outcome.ok) {
    return json({ error: outcome.error }, outcome.error === 'query_too_short' ? 400 : 502);
  }
  return json({ results: outcome.results, source: 'apple_music' }, 200, 300);
}
