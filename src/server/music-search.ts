/**
 * Song search for the Music Director, backed by Apple's public iTunes Search API.
 *
 * Families pick the songs; the funeral company plays them. We only store a
 * reference (title, artist, album, length, cover, Apple Music link). Apple's
 * terms allow previews and artwork only to promote the store item, so every
 * result carries its Apple Music link and the UI shows it next to the preview.
 */

export type MusicSearchResult = {
  /** Stable id, e.g. `itunes:1440857781`. */
  id: string;
  title: string;
  artist: string;
  album: string | null;
  durationMs: number | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  appleMusicUrl: string | null;
  explicit: boolean;
};

export type MusicSearchOutcome =
  | { ok: true; results: MusicSearchResult[]; cached: boolean }
  | { ok: false; error: 'query_too_short' | 'search_unavailable' };

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';
const CACHE_TTL_MS = 30 * 60_000;
const CACHE_MAX = 300;
const TIMEOUT_MS = 6_000;
export const MUSIC_SEARCH_MIN_QUERY = 2;
export const MUSIC_SEARCH_LIMIT = 25;

const cache = new Map<string, { at: number; results: MusicSearchResult[] }>();

type ItunesTrack = {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackTimeMillis?: number;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  trackExplicitness?: string;
};

function httpsOnly(url: string | undefined): string | null {
  if (!url) return null;
  const secure = url.replace(/^http:\/\//i, 'https://');
  return /^https:\/\//i.test(secure) && secure.length <= 500 ? secure : null;
}

/** iTunes serves 100x100 covers; the same path gives sharper sizes. */
export function sharperArtwork(url: string | null, size = 300): string | null {
  if (!url) return null;
  return url.replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/i, `/${size}x${size}bb.$2`);
}

export function mapItunesResults(payload: unknown): MusicSearchResult[] {
  const rows =
    payload && typeof payload === 'object' && Array.isArray((payload as { results?: unknown }).results)
      ? ((payload as { results: ItunesTrack[] }).results)
      : [];
  const seen = new Set<string>();
  const out: MusicSearchResult[] = [];
  for (const row of rows) {
    if (row.wrapperType !== 'track' || row.kind !== 'song') continue;
    if (!row.trackId || !row.trackName || !row.artistName) continue;
    const id = `itunes:${row.trackId}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const duration =
      typeof row.trackTimeMillis === 'number' && row.trackTimeMillis > 0 && row.trackTimeMillis <= 60 * 60_000
        ? Math.round(row.trackTimeMillis)
        : null;
    out.push({
      id,
      title: row.trackName.slice(0, 160),
      artist: row.artistName.slice(0, 160),
      album: row.collectionName ? row.collectionName.slice(0, 200) : null,
      durationMs: duration,
      artworkUrl: sharperArtwork(httpsOnly(row.artworkUrl100)),
      previewUrl: httpsOnly(row.previewUrl),
      appleMusicUrl: httpsOnly(row.trackViewUrl),
      explicit: row.trackExplicitness === 'explicit',
    });
  }
  return out;
}

export function normalizeMusicQuery(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
}

/** Store country for results (affects catalogue and link). Dutch families get the NL store. */
export function storeCountryForLocale(locale: string | null | undefined): string {
  const map: Record<string, string> = {
    nl: 'NL',
    de: 'DE',
    fr: 'FR',
    es: 'ES',
    pt: 'PT',
    it: 'IT',
    pl: 'PL',
    en: 'GB',
  };
  return map[(locale ?? '').slice(0, 2).toLowerCase()] ?? 'NL';
}

export async function searchSongs(input: {
  query: string;
  country?: string;
  fetchImpl?: typeof fetch;
}): Promise<MusicSearchOutcome> {
  const query = normalizeMusicQuery(input.query);
  if (query.length < MUSIC_SEARCH_MIN_QUERY) {
    return { ok: false, error: 'query_too_short' };
  }
  const country = /^[A-Z]{2}$/.test(input.country ?? '') ? input.country! : 'NL';
  const key = `${country}:${query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { ok: true, results: hit.results, cached: true };
  }

  const url = new URL(ITUNES_SEARCH_URL);
  url.searchParams.set('term', query);
  url.searchParams.set('media', 'music');
  url.searchParams.set('entity', 'song');
  url.searchParams.set('limit', String(MUSIC_SEARCH_LIMIT));
  url.searchParams.set('country', country);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await (input.fetchImpl ?? fetch)(url, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      return { ok: false, error: 'search_unavailable' };
    }
    const results = mapItunesResults(await response.json());
    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, { at: Date.now(), results });
    return { ok: true, results, cached: false };
  } catch {
    return { ok: false, error: 'search_unavailable' };
  } finally {
    clearTimeout(timer);
  }
}

/** Test hook. */
export function clearMusicSearchCache(): void {
  cache.clear();
}
