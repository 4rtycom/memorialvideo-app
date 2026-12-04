import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  clearMusicSearchCache,
  mapItunesResults,
  searchSongs,
  sharperArtwork,
  storeCountryForLocale,
} from './music-search';

const SAMPLE = {
  resultCount: 3,
  results: [
    {
      wrapperType: 'track',
      kind: 'song',
      trackId: 111,
      trackName: 'Amazing Grace',
      artistName: 'Il Divo',
      collectionName: 'The Promise',
      trackTimeMillis: 242_000,
      artworkUrl100: 'http://is1-ssl.mzstatic.com/image/thumb/a/b/100x100bb.jpg',
      previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/p.m4a',
      trackViewUrl: 'https://music.apple.com/nl/album/x/1?i=111',
      trackExplicitness: 'notExplicit',
    },
    { wrapperType: 'track', kind: 'music-video', trackId: 222, trackName: 'Video', artistName: 'X' },
    { wrapperType: 'track', kind: 'song', trackId: 111, trackName: 'Duplicate', artistName: 'Y' },
  ],
};

afterEach(() => {
  clearMusicSearchCache();
});

describe('music search (Apple Music catalogue)', () => {
  it('maps songs only, de-duplicates, forces https and sharper covers', () => {
    const results = mapItunesResults(SAMPLE);
    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      id: 'itunes:111',
      title: 'Amazing Grace',
      artist: 'Il Divo',
      album: 'The Promise',
      durationMs: 242_000,
      artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/a/b/300x300bb.jpg',
      previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/p.m4a',
      appleMusicUrl: 'https://music.apple.com/nl/album/x/1?i=111',
      explicit: false,
    });
    expect(mapItunesResults(null)).toEqual([]);
    expect(sharperArtwork('https://x/100x100bb.jpg', 600)).toBe('https://x/600x600bb.jpg');
  });

  it('refuses very short queries without calling Apple', async () => {
    const fetchImpl = vi.fn();
    expect(await searchSongs({ query: ' a ', fetchImpl })).toEqual({ ok: false, error: 'query_too_short' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('asks the store of the family language and caches the answer', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(SAMPLE), { status: 200 }));
    const first = await searchSongs({ query: 'amazing  grace', country: 'NL', fetchImpl });
    const second = await searchSongs({ query: 'Amazing Grace', country: 'NL', fetchImpl });
    expect(first.ok && first.results).toHaveLength(1);
    expect(second.ok && second.cached).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const url = new URL(String((fetchImpl.mock.calls[0] as unknown[])[0]));
    expect(url.hostname).toBe('itunes.apple.com');
    expect(url.searchParams.get('term')).toBe('amazing grace');
    expect(url.searchParams.get('entity')).toBe('song');
    expect(url.searchParams.get('country')).toBe('NL');
    expect(storeCountryForLocale('nl')).toBe('NL');
    expect(storeCountryForLocale('de')).toBe('DE');
  });

  it('reports the search as unavailable when Apple fails', async () => {
    const failing = vi.fn(async () => new Response('busy', { status: 503 }));
    expect(await searchSongs({ query: 'hallelujah', fetchImpl: failing })).toEqual({
      ok: false,
      error: 'search_unavailable',
    });
    const throwing = vi.fn(async () => {
      throw new Error('network');
    });
    expect(await searchSongs({ query: 'hallelujah', fetchImpl: throwing })).toEqual({
      ok: false,
      error: 'search_unavailable',
    });
  });
});
