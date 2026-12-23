'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { LaunchLanguage, MusicSongReference } from '@memorialvideo/contracts';
import { creatorT } from '@/lib/creator-ui-messages';
import { authorizeLocalUpload, uploadAuthorizedFile } from '@/lib/local-tus-upload';
import { analyzeSongFile } from '@/lib/song-analysis';

export type SongSearchResult = {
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

/** Development-only songs from the in-app catalogue (empty in production). */
export type DevCatalogTrack = {
  trackId: string;
  title: string;
  artistDisplay?: string;
  durationMs?: number;
  previewUrl?: string;
};

type UploadState =
  | { kind: 'idle' }
  | { kind: 'analysing'; name: string }
  | { kind: 'uploading'; name: string; pct: number }
  | { kind: 'failed'; message: string };

type SearchState =
  | { kind: 'idle' }
  | { kind: 'searching' }
  | { kind: 'results'; query: string; results: SongSearchResult[] }
  | { kind: 'unavailable' };

export function formatSongLength(ms: number | null | undefined): string {
  if (!ms || ms <= 0) return '';
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** "3:45" or "3.45" or "3" (minutes) → ms; null when unreadable. */
export function parseSongLength(raw: string): number | null {
  const value = raw.trim();
  if (!value) return null;
  const match = /^(\d{1,2})(?:[:.,](\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const minutes = Number(match[1]);
  const seconds = match[2] ? Number(match[2].padEnd(2, '0')) : 0;
  if (seconds > 59) return null;
  const ms = (minutes * 60 + seconds) * 1000;
  return ms > 0 && ms <= 60 * 60_000 ? ms : null;
}

function Cover({ src, size }: { src: string | null; size: number }) {
  if (!src) {
    return (
      <span
        className="song-cover song-cover-empty"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        ♪
      </span>
    );
  }
  return (
    <img className="song-cover" src={src} alt="" width={size} height={size} loading="lazy" />
  );
}

export { Cover as SongCover };

/**
 * Song search in a dark side drawer (bottom sheet on phones): type, listen to a
 * 30-second fragment, choose. Falls back to typing the song in by hand.
 */
export function SongSearchDrawer({
  open,
  locale,
  slotLabel,
  current,
  devTracks,
  onClose,
  onChoose,
}: {
  open: boolean;
  locale: LaunchLanguage;
  slotLabel: string;
  current: MusicSongReference | null;
  devTracks: DevCatalogTrack[];
  onClose: () => void;
  onChoose: (song: MusicSongReference) => void;
}) {
  const t = (key: Parameters<typeof creatorT>[1]) => creatorT(locale, key);
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'idle' });
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState({ title: '', artist: '', length: '', link: '' });
  const [manualError, setManualError] = useState<string | null>(null);
  const [upload, setUpload] = useState<UploadState>({ kind: 'idle' });
  const [declared, setDeclared] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  function stopPreview() {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlayingId(null);
  }

  // Reset and focus on open; stop audio on close.
  useEffect(() => {
    if (!open) {
      stopPreview();
      return;
    }
    const previous = document.activeElement as HTMLElement | null;
    setManualOpen(false);
    setManualError(null);
    setUpload({ kind: 'idle' });
    setDeclared(false);
    setManual({
      title: current?.title ?? '',
      artist: current?.artist ?? '',
      length: formatSongLength(current?.durationMs),
      link: current?.linkUrl ?? '',
    });
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);

  // Debounced search.
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setState({ kind: 'idle' });
      return;
    }
    setState({ kind: 'searching' });
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/music/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(String(response.status));
          const body = (await response.json()) as { results?: SongSearchResult[] };
          setState({ kind: 'results', query: q, results: body.results ?? [] });
        })
        .catch((error: unknown) => {
          if ((error as { name?: string })?.name === 'AbortError') return;
          setState({ kind: 'unavailable' });
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  useEffect(() => () => stopPreview(), []);

  function togglePreview(id: string, url: string | null | undefined) {
    if (!url) return;
    if (playingId === id) {
      stopPreview();
      return;
    }
    stopPreview();
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingId(id);
    audio.addEventListener('ended', () => {
      if (audioRef.current === audio) stopPreview();
    });
    void audio.play().catch(() => {
      if (audioRef.current === audio) stopPreview();
    });
  }

  function choose(result: SongSearchResult) {
    stopPreview();
    onChoose({
      title: result.title,
      artist: result.artist,
      linkUrl: result.appleMusicUrl,
      linkPlatform: result.appleMusicUrl ? 'apple_music' : null,
      catalogTrackKey: null,
      durationMs: result.durationMs,
      notes: '',
      albumTitle: result.album,
      artworkUrl: result.artworkUrl,
      audioAssetId: null,
      beatGrid: null,
    });
  }

  function chooseDev(track: DevCatalogTrack) {
    stopPreview();
    onChoose({
      title: track.title,
      artist: track.artistDisplay ?? '',
      linkUrl: null,
      linkPlatform: null,
      catalogTrackKey: track.trackId,
      durationMs: track.durationMs ?? null,
      notes: '',
      albumTitle: null,
      artworkUrl: null,
      audioAssetId: null,
      beatGrid: null,
    });
  }

  function saveManual() {
    const title = manual.title.trim();
    if (!title) {
      setManualError(t('creator.music.search.manualNeedsTitle'));
      return;
    }
    const lengthMs = manual.length.trim() ? parseSongLength(manual.length) : null;
    if (manual.length.trim() && lengthMs === null) {
      setManualError(t('creator.music.search.manualBadLength'));
      return;
    }
    const link = manual.link.trim();
    let linkUrl: string | null = null;
    let linkPlatform: MusicSongReference['linkPlatform'] = null;
    if (link) {
      try {
        const url = new URL(link);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
        linkUrl = url.toString();
        const host = url.hostname.toLowerCase();
        linkPlatform = host.includes('spotify')
          ? 'spotify'
          : host.includes('apple.com')
            ? 'apple_music'
            : host.includes('youtu')
              ? 'youtube'
              : 'other';
      } catch {
        setManualError(t('creator.music.search.manualBadLink'));
        return;
      }
    }
    // Renaming an uploaded song keeps the file and its beat.
    const keepUpload = Boolean(current?.audioAssetId);
    onChoose({
      title,
      artist: manual.artist.trim(),
      linkUrl,
      linkPlatform,
      catalogTrackKey: null,
      durationMs: keepUpload ? (current?.durationMs ?? lengthMs) : lengthMs,
      notes: '',
      albumTitle: null,
      artworkUrl: null,
      audioAssetId: keepUpload ? (current?.audioAssetId ?? null) : null,
      beatGrid: keepUpload ? (current?.beatGrid ?? null) : null,
    });
  }

  async function uploadSong(file: File) {
    stopPreview();
    const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 160) || 'Song';
    setUpload({ kind: 'analysing', name });
    try {
      const analysis = await analyzeSongFile(file);
      setUpload({ kind: 'uploading', name, pct: 0 });
      const auth = await authorizeLocalUpload({
        title: name,
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        byteSize: file.size,
        musicRightsConfirmed: true,
        purpose: 'song',
      });
      await uploadAuthorizedFile({
        auth,
        file,
        onProgress: (sent, total) =>
          setUpload({ kind: 'uploading', name, pct: total > 0 ? Math.round((sent / total) * 100) : 0 }),
      });
      setUpload({ kind: 'idle' });
      onChoose({
        title: manual.title.trim() && manual.title.trim() !== (current?.title ?? '') ? manual.title.trim() : name,
        artist: manual.artist.trim(),
        linkUrl: null,
        linkPlatform: null,
        catalogTrackKey: null,
        durationMs: analysis.durationMs,
        notes: '',
        albumTitle: null,
        artworkUrl: null,
        audioAssetId: auth.assetId,
        beatGrid: analysis.beatGrid,
      });
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : '';
      setUpload({
        kind: 'failed',
        message:
          code === 'unreadable_audio' || code === 'no_audio_support'
            ? t('creator.music.upload.unreadable')
            : code === 'song_length'
              ? t('creator.music.upload.tooLong')
              : code === 'song_limit'
                ? t('creator.music.upload.limit')
                : code === 'authorize_413' || code === 'authorize_400'
                  ? t('creator.music.upload.tooBig')
                  : t('creator.music.upload.failed'),
      });
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const focusables = panelRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input, a[href], [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (!open) return null;

  const devMatches =
    devTracks.length > 0
      ? devTracks.filter((track) =>
          `${track.title} ${track.artistDisplay ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()),
        )
      : [];

  return (
    <div className="song-drawer-root" onKeyDown={onKeyDown}>
      <button
        type="button"
        className="song-drawer-scrim"
        aria-label={t('creator.music.search.close')}
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="song-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="song-search-drawer"
      >
        <header className="song-drawer-head">
          <h2 id={titleId} className="song-drawer-title">
            {t('creator.music.search.title').replace('{slot}', slotLabel)}
          </h2>
          <button type="button" className="song-drawer-close" onClick={onClose}>
            <span aria-hidden="true">×</span>
            <span className="sr-only">{t('creator.music.search.close')}</span>
          </button>
        </header>

        <label className="song-search-field">
          <span className="sr-only">{t('creator.music.search.placeholder')}</span>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('creator.music.search.placeholder')}
            autoComplete="off"
            enterKeyHint="search"
            data-testid="song-search-input"
          />
        </label>

        <div className="song-drawer-body">
          <p className="sr-only" role="status" aria-live="polite">
            {state.kind === 'searching'
              ? t('creator.music.search.searching')
              : state.kind === 'results'
                ? t('creator.music.search.count').replace('{count}', String(state.results.length))
                : ''}
          </p>

          {state.kind === 'idle' ? (
            <p className="song-drawer-hint">{t('creator.music.search.empty')}</p>
          ) : null}
          {state.kind === 'searching' ? (
            <p className="song-drawer-hint" aria-hidden="true">
              {t('creator.music.search.searching')}
            </p>
          ) : null}
          {state.kind === 'unavailable' ? (
            <p className="song-drawer-hint" role="alert">
              {t('creator.music.search.unavailable')}
            </p>
          ) : null}
          {state.kind === 'results' && state.results.length === 0 ? (
            <p className="song-drawer-hint">
              {t('creator.music.search.noResults').replace('{q}', state.query)}
            </p>
          ) : null}

          {state.kind === 'results' && state.results.length > 0 ? (
            <ul className="song-results" data-testid="song-results">
              {state.results.map((result) => {
                const chosen =
                  current?.title === result.title && current?.artist === result.artist;
                const playing = playingId === result.id;
                return (
                  <li key={result.id} className={`song-result ${chosen ? 'is-chosen' : ''}`}>
                    <div className="song-result-cover">
                      <Cover src={result.artworkUrl} size={52} />
                      {result.previewUrl ? (
                        <button
                          type="button"
                          className={`song-play ${playing ? 'is-playing' : ''}`}
                          aria-pressed={playing}
                          aria-label={`${playing ? t('creator.music.search.stop') : t('creator.music.search.play')}: ${result.title}`}
                          onClick={() => togglePreview(result.id, result.previewUrl)}
                        >
                          {playing ? (
                            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
                              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
                            </svg>
                          ) : (
                            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                              <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
                            </svg>
                          )}
                        </button>
                      ) : null}
                    </div>
                    <div className="song-result-text">
                      <span className="song-result-title">
                        {result.title}
                        {result.explicit ? (
                          <span className="song-explicit" title="Explicit">
                            E
                          </span>
                        ) : null}
                      </span>
                      <span className="song-result-meta">
                        {result.artist}
                        {result.album ? `, ${result.album}` : ''}
                      </span>
                      {result.appleMusicUrl ? (
                        <a
                          className="song-result-store"
                          href={result.appleMusicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t('creator.music.search.openApple')}
                        </a>
                      ) : null}
                    </div>
                    <span className="song-result-length">{formatSongLength(result.durationMs)}</span>
                    <button
                      type="button"
                      className="song-choose"
                      onClick={() => choose(result)}
                      aria-label={`${t('creator.music.search.choose')}: ${result.title}, ${result.artist}`}
                    >
                      {chosen ? t('creator.music.search.chosen') : t('creator.music.search.choose')}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {devMatches.length > 0 ? (
            <section className="song-dev">
              <h3 className="song-dev-title">{t('creator.music.search.devCatalog')}</h3>
              <ul className="song-results">
                {devMatches.map((track) => (
                  <li key={track.trackId} className="song-result">
                    <div className="song-result-cover">
                      <Cover src={null} size={52} />
                      {track.previewUrl ? (
                        <button
                          type="button"
                          className={`song-play ${playingId === track.trackId ? 'is-playing' : ''}`}
                          aria-pressed={playingId === track.trackId}
                          aria-label={`${t('creator.music.search.play')}: ${track.title}`}
                          onClick={() => togglePreview(track.trackId, track.previewUrl)}
                        >
                          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                            <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
                          </svg>
                        </button>
                      ) : null}
                    </div>
                    <div className="song-result-text">
                      <span className="song-result-title">{track.title}</span>
                      <span className="song-result-meta">{track.artistDisplay ?? ''}</span>
                    </div>
                    <span className="song-result-length">{formatSongLength(track.durationMs)}</span>
                    <button type="button" className="song-choose" onClick={() => chooseDev(track)}>
                      {t('creator.music.search.choose')}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="song-upload" aria-labelledby={`${titleId}-upload`}>
            <h3 id={`${titleId}-upload`} className="song-upload-title">
              {t('creator.music.upload.title')}
            </h3>
            <p className="song-upload-body">{t('creator.music.upload.body')}</p>
            <label className="song-upload-declare">
              <input
                type="checkbox"
                checked={declared}
                onChange={(event) => setDeclared(event.target.checked)}
                data-testid="song-upload-declare"
              />
              <span>{t('creator.music.upload.declare')}</span>
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,.mp3,.m4a,.aac,.wav"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void uploadSong(file);
              }}
              data-testid="song-upload-input"
            />
            <button
              type="button"
              className="song-choose song-upload-button"
              disabled={!declared || upload.kind === 'analysing' || upload.kind === 'uploading'}
              onClick={() => fileRef.current?.click()}
            >
              {t('creator.music.upload.choose')}
            </button>
            <p className="song-upload-status" role="status" aria-live="polite">
              {upload.kind === 'analysing'
                ? t('creator.music.upload.analysing').replace('{name}', upload.name)
                : upload.kind === 'uploading'
                  ? t('creator.music.upload.uploading')
                      .replace('{name}', upload.name)
                      .replace('{pct}', String(upload.pct))
                  : ''}
            </p>
            {upload.kind === 'failed' ? (
              <p className="song-manual-error" role="alert">
                {upload.message}
              </p>
            ) : null}
          </section>

          <section className="song-manual">
            <button
              type="button"
              className="song-manual-toggle"
              aria-expanded={manualOpen}
              onClick={() => setManualOpen((value) => !value)}
            >
              {t('creator.music.search.manual')}
            </button>
            {manualOpen ? (
              <form
                className="song-manual-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveManual();
                }}
              >
                <label>
                  {t('creator.music.songTitle')}
                  <input
                    value={manual.title}
                    maxLength={160}
                    onChange={(event) => setManual((m) => ({ ...m, title: event.target.value }))}
                  />
                </label>
                <label>
                  {t('creator.music.songArtist')}
                  <input
                    value={manual.artist}
                    maxLength={160}
                    onChange={(event) => setManual((m) => ({ ...m, artist: event.target.value }))}
                  />
                </label>
                <label>
                  {t('creator.music.search.length')}
                  <input
                    value={manual.length}
                    inputMode="numeric"
                    placeholder="3:45"
                    maxLength={5}
                    onChange={(event) => setManual((m) => ({ ...m, length: event.target.value }))}
                  />
                </label>
                <label>
                  {t('creator.music.songLink')}
                  <input
                    value={manual.link}
                    inputMode="url"
                    placeholder="https://open.spotify.com/…"
                    maxLength={500}
                    onChange={(event) => setManual((m) => ({ ...m, link: event.target.value }))}
                  />
                </label>
                {manualError ? (
                  <p className="song-manual-error" role="alert">
                    {manualError}
                  </p>
                ) : null}
                <button type="submit" className="song-choose song-manual-save">
                  {t('creator.music.search.manualSave')}
                </button>
              </form>
            ) : null}
          </section>
        </div>

        <footer className="song-drawer-foot">{t('creator.music.search.attribution')}</footer>
      </div>
    </div>
  );
}
