'use client';

import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  MAX_SERVICE_SONGS,
  defaultMusicDirectorSlotLabel,
  isServiceSongSlot,
  nextServiceSongId,
  type LaunchLanguage,
  type MusicDirectorPlan,
  type MusicDirectorSlot,
  type MusicDirectorSlotId,
  type MusicSourceState,
} from '@memorialvideo/contracts';
import {
  PACK_FILM_MINUTE_CAPS,
  projectFilmDurationSeconds,
  filmExceedsPackAllowance,
  resolveCherishedSongDurationMs,
} from '@memorialvideo/domain/client';
import { SongCover, SongSearchDrawer, formatSongLength } from '@/components/SongSearchDrawer';
import { Button, Card, ErrorState } from '@/components/ui';
import { creatorT, type CreatorUiKey } from '@/lib/creator-ui-messages';

type CatalogTrack = {
  trackId: string;
  title: string;
  artistDisplay?: string;
  mood: string;
  licenseStatus: string;
  previewUrl?: string;
  momentTags?: string[];
  durationMs?: number;
};

type LoadBody = {
  enabled?: boolean;
  plan?: MusicDirectorPlan;
  hasTimeline?: boolean;
  applied?: boolean;
  clipCount?: number;
  hasPlayableAudio?: boolean;
  openingTitle?: string;
  displayName?: string;
  note?: string;
  error?: string;
};


function emptySong(): MusicDirectorSlot['song'] {
  return {
    title: '',
    artist: '',
    linkUrl: null,
    linkPlatform: null,
    catalogTrackKey: null,
    durationMs: null,
    notes: '',
    albumTitle: null,
    artworkUrl: null,
    audioAssetId: null,
    beatGrid: null,
  };
}

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

const PLATFORM_NAMES: Record<string, string> = {
  spotify: 'Spotify',
  apple_music: 'Apple Music',
  youtube: 'YouTube',
};

function inferSlotState(slot: MusicDirectorSlot): MusicSourceState {
  if (slot.sourceState === 'venue_playback') return 'venue_playback';
  if (slot.song.catalogTrackKey) return 'audio_available';
  if (slot.song.title.trim() || slot.song.artist.trim() || slot.song.linkUrl) {
    return 'song_identified';
  }
  return 'empty';
}

function withInferred(plan: MusicDirectorPlan): MusicDirectorPlan {
  return {
    ...plan,
    slots: plan.slots.map((slot) => ({
      ...slot,
      sourceState: inferSlotState(slot),
    })),
  };
}

export function MusicDirectorPanel({
  locale = 'en',
  compact = false,
  openingTitle: openingTitleProp = '',
  displayName = '',
}: {
  locale?: LaunchLanguage;
  /** Compact embed for Guided Edit — same Music Director, less chrome. */
  compact?: boolean;
  openingTitle?: string;
  displayName?: string;
}) {
  const router = useRouter();
  const t = (key: CreatorUiKey) => creatorT(locale, key);
  const [plan, setPlan] = useState<MusicDirectorPlan | null>(null);
  const [tracks, setTracks] = useState<CatalogTrack[]>([]);
  const [drawerSlot, setDrawerSlot] = useState<MusicDirectorSlotId | null>(null);
  const [openingTitle, setOpeningTitle] = useState(openingTitleProp || displayName);
  const [openingSaved, setOpeningSaved] = useState(false);
  const [hasTimeline, setHasTimeline] = useState(false);
  const [applied, setApplied] = useState(false);
  const [clipCount, setClipCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed' | 'off'>('loading');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [filmState, setFilmState] = useState<'idle' | 'working' | 'done' | 'failed'>('idle');
  const [filmMessage, setFilmMessage] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const dirtyRef = useRef(false);
  const saveSeqRef = useRef(0);

  function loadAll() {
    setLoadState('loading');
    setError(null);
    void Promise.all([
      fetch('/api/music-director').then(async (r) => {
        const body = (await r.json()) as LoadBody;
        if (!r.ok) {
          throw new Error(body.error ?? 'load_failed');
        }
        return body;
      }),
      fetch('/api/music/catalog').then(async (r) => {
        if (!r.ok) return { tracks: [] as CatalogTrack[] };
        return (await r.json()) as { tracks: CatalogTrack[] };
      }),
    ])
      .then(([director, catalog]) => {
        if (director.enabled === false) {
          setLoadState('off');
          return;
        }
        if (director.plan) {
          dirtyRef.current = false;
          setPlan(withInferred(director.plan));
        }
        setHasTimeline(Boolean(director.hasTimeline));
        setApplied(Boolean(director.applied));
        setClipCount(director.clipCount ?? 0);
        if (director.openingTitle !== undefined) {
          setOpeningTitle(director.openingTitle || director.displayName || displayName);
        }
        setTracks(catalog.tracks ?? []);
        setLoadState('ready');
      })
      .catch(() => {
        setError(t('creator.music.directorLoadFailed'));
        setLoadState('failed');
      });
  }

  useEffect(() => {
    loadAll();
  }, []);

  /** Entrance and exit by name; service songs counted in their current order. */
  function slotLabel(slotId: MusicDirectorSlotId): string {
    if (slotId === 'opening') return t('creator.music.slot.opening');
    if (slotId === 'farewell') return t('creator.music.slot.farewell');
    const songs = (plan?.slots ?? []).filter((slot) => isServiceSongSlot(slot.id));
    const position = songs.findIndex((slot) => slot.id === slotId) + 1;
    return t('creator.music.slot.song').replace('{n}', String(position || 1));
  }

  /** Add a song before the exit, or the entrance / exit itself. */
  function addMoment(kind: 'song' | 'opening' | 'farewell') {
    changePlan((prev) => {
      const ids = prev.slots.map((slot) => slot.id);
      const id = kind === 'song' ? nextServiceSongId(ids) : kind;
      if (!id || ids.includes(id)) return prev;
      const fresh: MusicDirectorSlot = {
        id,
        label: defaultMusicDirectorSlotLabel(id),
        order: 0,
        sourceState: 'empty',
        song: emptySong(),
      };
      const slots = [...prev.slots];
      if (kind === 'opening') slots.unshift(fresh);
      else if (kind === 'farewell') slots.push(fresh);
      else {
        const exit = slots.findIndex((slot) => slot.id === 'farewell');
        slots.splice(exit >= 0 ? exit : slots.length, 0, fresh);
      }
      return {
        ...prev,
        slotsCustomized: true,
        slots: slots.map((slot, order) => ({ ...slot, order })),
      };
    });
  }

  function removeMoment(slotId: MusicDirectorSlotId) {
    changePlan((prev) => ({
      ...prev,
      slotsCustomized: true,
      slots: prev.slots
        .filter((slot) => slot.id !== slotId)
        .map((slot, order) => ({ ...slot, order })),
      speechPauses: prev.speechPauses.filter((pause) => pause.afterSlot !== slotId),
    }));
  }

  /** Move a service song one place up or down among the songs. */
  function moveSong(slotId: MusicDirectorSlotId, direction: -1 | 1) {
    changePlan((prev) => {
      const slots = [...prev.slots];
      const from = slots.findIndex((slot) => slot.id === slotId);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= slots.length) return prev;
      if (!isServiceSongSlot(slots[to]!.id)) return prev;
      [slots[from], slots[to]] = [slots[to]!, slots[from]!];
      return {
        ...prev,
        slotsCustomized: true,
        slots: slots.map((slot, order) => ({ ...slot, order })),
      };
    });
  }

  function changePlan(update: (prev: MusicDirectorPlan) => MusicDirectorPlan) {
    dirtyRef.current = true;
    setPlan((prev) => (prev ? withInferred(update(prev)) : prev));
    setApplied(false);
  }

  function setSlotSong(slotId: MusicDirectorSlotId, song: MusicDirectorSlot['song']) {
    changePlan((prev) => ({
      ...prev,
      slots: prev.slots.map((slot) =>
        slot.id === slotId ? { ...slot, song, sourceState: 'empty' } : slot,
      ),
    }));
  }

  function addSpeechPause(afterSlot: MusicDirectorSlotId | null) {
    changePlan((prev) => ({
      ...prev,
      speechPauses: [
        ...prev.speechPauses,
        {
          id: `pause_${afterSlot ?? 'start'}_${Date.now().toString(36)}`,
          afterSlot,
          label: t('creator.music.pauseDefaultLabel'),
          waitingNote: t('creator.music.pauseDefaultNote'),
          enabled: true,
        },
      ],
    }));
  }

  function renameSpeechPause(id: string, label: string) {
    changePlan((prev) => ({
      ...prev,
      speechPauses: prev.speechPauses.map((pause) =>
        pause.id === id ? { ...pause, label } : pause,
      ),
    }));
  }

  function removeSpeechPause(id: string) {
    changePlan((prev) => ({
      ...prev,
      speechPauses: prev.speechPauses.filter((pause) => pause.id !== id),
    }));
  }

  async function persist(current: MusicDirectorPlan, action: 'save' | 'apply' = 'save') {
    const seq = ++saveSeqRef.current;
    setSaveState('saving');
    setError(null);
    const payload = withInferred({
      ...current,
      speechPauses: current.speechPauses.map((pause) => ({
        ...pause,
        label: pause.label.trim() || t('creator.music.pauseDefaultLabel'),
      })),
      updatedAt: new Date().toISOString(),
    });
    try {
      const response = await fetch('/api/music-director', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, plan: payload }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        clipCount?: number;
        applied?: boolean;
      };
      if (seq !== saveSeqRef.current) return;
      if (!response.ok) {
        setSaveState('failed');
        if (action === 'apply') {
          setError(
            body.message ??
              (body.error === 'needs_timeline'
                ? t('creator.music.needFilm')
                : t('creator.music.directorSaveFailed')),
          );
        }
        return;
      }
      if (typeof body.clipCount === 'number') setClipCount(body.clipCount);
      if (typeof body.applied === 'boolean') setApplied(body.applied);
      if (action === 'apply' && body.applied) setHasTimeline(true);
      setSaveState('saved');
      router.refresh();
    } catch {
      if (seq === saveSeqRef.current) setSaveState('failed');
    }
  }

  // Autosave: one second after the last change.
  useEffect(() => {
    if (!plan || !dirtyRef.current) return;
    const timer = window.setTimeout(() => {
      dirtyRef.current = false;
      void persist(plan);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [plan]);

  async function putSongsInFilm(current: MusicDirectorPlan) {
    setFilmState('working');
    setFilmMessage([]);
    saveSeqRef.current += 1;
    dirtyRef.current = false;
    try {
      const response = await fetch('/api/music-director', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'film', plan: withInferred(current) }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        songCount?: number;
        report?: { filmFrames: number; musicEndsEarly: boolean; musicTrimmed: boolean };
      };
      if (!response.ok || !body.report) {
        setFilmState('failed');
        setFilmMessage([
          body.error === 'needs_timeline'
            ? t('creator.music.needFilm')
            : body.error === 'no_uploaded_songs'
              ? t('creator.music.film.none')
              : t('creator.music.film.failed'),
        ]);
        return;
      }
      const lines = [
        t(body.songCount === 1 ? 'creator.music.film.doneOne' : 'creator.music.film.done')
          .replace('{count}', String(body.songCount ?? 0))
          .replace('{length}', formatSongLength((body.report.filmFrames / 30) * 1000)),
      ];
      if (body.report.musicEndsEarly) lines.push(t('creator.music.film.musicEndsEarly'));
      if (body.report.musicTrimmed) lines.push(t('creator.music.film.musicTrimmed'));
      setFilmMessage(lines);
      setFilmState('done');
      setSaveState('saved');
      setHasTimeline(true);
      router.refresh();
    } catch {
      setFilmState('failed');
      setFilmMessage([t('creator.music.film.failed')]);
    }
  }

  function saveOpeningTitle() {
    startTransition(async () => {
      const response = await fetch('/api/tributes/active', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ openingTitle: openingTitle.trim() }),
      });
      setOpeningSaved(response.ok);
      router.refresh();
    });
  }

  const projection = useMemo(() => {
    if (!plan) return null;
    return projectFilmDurationSeconds({
      visualDurationSeconds: 0,
      musicDirectorPlan: plan,
    });
  }, [plan]);

  /** Start time of each moment and each song's length, in service order. */
  const order = useMemo(() => {
    if (!plan) return [];
    let cursor = 0;
    return plan.slots.map((slot) => {
      const filled = slot.sourceState !== 'empty';
      const resolved = filled ? resolveCherishedSongDurationMs({ song: slot.song }) : null;
      const startMs = cursor;
      if (resolved) cursor += resolved.durationMs;
      return {
        slot,
        filled,
        startMs,
        durationMs: resolved?.durationMs ?? 0,
        estimated: resolved?.estimated ?? false,
      };
    });
  }, [plan]);

  const includedMinutes = PACK_FILM_MINUTE_CAPS['life-story'];
  const includedMs = includedMinutes * 60_000;
  const totalMs = order.reduce((sum, row) => sum + row.durationMs, 0);
  const overIncluded = projection
    ? filmExceedsPackAllowance(projection.projectedDurationSeconds)
    : false;
  const anyEstimated = order.some((row) => row.filled && row.estimated);
  const filledCount = order.filter((row) => row.filled).length;
  const uploadedCount = order.filter((row) => row.slot.song.audioAssetId).length;

  if (loadState === 'loading' && !plan) {
    return (
      <Card className="!p-7" data-testid="music-director-panel">
        <p className="text-[14px] text-[color:var(--muted)] m-0" role="status">
          {t('creator.music.directorLoading')}
        </p>
      </Card>
    );
  }

  if (loadState === 'off') {
    return (
      <Card soft className="!p-7" data-testid="music-director-panel">
        <p className="m-0 text-[color:var(--muted)]" role="status">
          {locale === 'nl'
            ? 'Muziek kiezen is nog niet beschikbaar. Je film wordt zonder muziek gemaakt; je kunt bij de dienst zelf muziek laten spelen.'
            : 'Choosing music is not available yet. Your film is made without music; the venue can play music of your choice during the service.'}
        </p>
      </Card>
    );
  }

  if (loadState === 'failed' && !plan) {
    return (
      <Card className="!p-7" data-testid="music-director-panel">
        <ErrorState
          title={error ?? t('creator.music.directorLoadFailed')}
          body={t('creator.music.safe')}
          action={
            <Button variant="secondary" onClick={loadAll}>
              {t('creator.music.retry')}
            </Button>
          }
        />
      </Card>
    );
  }

  if (!plan) return null;

  const drawerCurrent = drawerSlot
    ? (plan.slots.find((slot) => slot.id === drawerSlot)?.song ?? null)
    : null;

  const pausesAfter = (slotId: MusicDirectorSlotId | null) =>
    plan.speechPauses.filter((pause) => pause.afterSlot === slotId);

  function pauseRows(slotId: MusicDirectorSlotId | null) {
    return pausesAfter(slotId).map((pause) => (
      <li key={pause.id} className="service-pause" data-testid="service-pause">
        <span className="service-pause-mark" aria-hidden="true" />
        <label className="service-pause-label">
          <span className="sr-only">{t('creator.music.order.pauseName')}</span>
          <input
            value={pause.label}
            maxLength={120}
            onChange={(event) => renameSpeechPause(pause.id, event.target.value)}
          />
        </label>
        <span className="service-pause-note">{t('creator.music.order.pauseNote')}</span>
        <button
          type="button"
          className="service-link"
          onClick={() => removeSpeechPause(pause.id)}
        >
          {t('creator.music.removePause')}
        </button>
      </li>
    ));
  }

  const serviceSongTotal = plan.slots.filter((slot) => isServiceSongSlot(slot.id)).length;
  const addSongRow = (
    <li className="service-add-row">
      <button
        type="button"
        className="service-add"
        onClick={() => addMoment('song')}
        disabled={serviceSongTotal >= MAX_SERVICE_SONGS}
        data-testid="music-add-song"
      >
        + {t('creator.music.order.addSong')}
      </button>
      {serviceSongTotal >= MAX_SERVICE_SONGS ? (
        <span className="service-add-note">
          {t('creator.music.order.maxSongs').replace('{max}', String(MAX_SERVICE_SONGS))}
        </span>
      ) : null}
    </li>
  );

  const saveText =
    saveState === 'saving'
      ? t('creator.music.order.saving')
      : saveState === 'saved'
        ? t('creator.music.order.saved')
        : saveState === 'failed'
          ? t('creator.music.order.saveFailed')
          : '';

  return (
    <div className="grid gap-5" data-testid="music-director-panel">
      {!compact ? (
        <Card className="!p-7">
          <h2 className="serif text-[30px] m-0 mb-1">{t('creator.music.opening')}</h2>
          <p className="text-[color:var(--muted)] mt-0 mb-4">{t('creator.music.openingHint')}</p>
          <div className="flex flex-wrap gap-3 items-center">
            <input
              className="field flex-1 min-w-[220px] !mb-0"
              value={openingTitle}
              onChange={(e) => {
                setOpeningTitle(e.target.value);
                setOpeningSaved(false);
              }}
              maxLength={180}
              aria-label={t('creator.music.opening')}
            />
            <Button variant="secondary" disabled={pending} onClick={saveOpeningTitle}>
              {openingSaved ? t('creator.music.order.saved') : t('creator.music.saveOpening')}
            </Button>
          </div>
        </Card>
      ) : null}

      <section className="service-card" aria-labelledby="service-order-title">
        <header className="service-head">
          <div>
            <h2 id="service-order-title" className="service-title">
              {t('creator.music.order.title')}
            </h2>
            <p className="service-intro">{t('creator.music.directorIntro')}</p>
          </div>
          <div
            className={`service-total ${overIncluded ? 'is-over' : ''}`}
            data-testid="music-projected-length"
            role="status"
          >
            <span className="service-total-clock">
              {anyEstimated ? '≈ ' : ''}
              {formatSongLength(totalMs) || '0:00'}
            </span>
            <span className="service-total-max">
              {t('creator.music.order.ofMax').replace('{max}', `${includedMinutes}:00`)}
            </span>
          </div>
        </header>

        <div
          className={`service-ribbon ${overIncluded ? 'is-over' : ''}`}
          aria-hidden="true"
        >
          {order
            .filter((row) => row.filled)
            .map((row) => (
              <span
                key={row.slot.id}
                className={`service-ribbon-part ${row.estimated ? 'is-estimate' : ''}`}
                style={{ width: `${Math.min(100, (row.durationMs / includedMs) * 100)}%` }}
                title={`${slotLabel(row.slot.id)} ${formatSongLength(row.durationMs)}`}
              />
            ))}
        </div>
        <p className="service-ribbon-note">
          {overIncluded
            ? t('creator.music.projectedUpgrade').replace('{minutes}', String(includedMinutes))
            : filledCount === 0
              ? t('creator.music.order.startHint')
              : t('creator.music.projectedOk')}
          {anyEstimated ? ` ${t('creator.pack.projectedEstimateNote')}` : ''}
        </p>

        <ol className="service-list">
          {pauseRows(null)}
          {!plan.slots.some((slot) => slot.id === 'opening') ? (
            <li className="service-add-row">
              <button type="button" className="service-add" onClick={() => addMoment('opening')}>
                + {t('creator.music.order.addEntrance')}
              </button>
            </li>
          ) : null}
          {serviceSongTotal === 0 && !plan.slots.some((slot) => slot.id === 'opening') ? addSongRow : null}
          {order.map((row, index) => {
            const { slot } = row;
            const isLastSong =
              isServiceSongSlot(slot.id) && !isServiceSongSlot(plan.slots[index + 1]?.id ?? '');
            const song = slot.song;
            const platform = song.linkPlatform ? PLATFORM_NAMES[song.linkPlatform] : null;
            return (
              <Fragment key={slot.id}>
                <li
                  className={`service-row ${row.filled ? 'is-filled' : 'is-empty'}`}
                  data-testid={`music-slot-${slot.id}`}
                >
                  <span className="service-time">
                    {row.filled ? formatSongLength(row.startMs) || '0:00' : ''}
                  </span>
                  <div className="service-moment-cell">
                    <span className="service-moment">{slotLabel(slot.id)}</span>
                    <span className="service-moment-tools">
                      {isServiceSongSlot(slot.id) ? (
                        <>
                          <button
                            type="button"
                            className="service-tool"
                            disabled={!isServiceSongSlot(plan.slots[index - 1]?.id ?? '')}
                            onClick={() => moveSong(slot.id, -1)}
                            aria-label={t('creator.music.order.moveUp').replace('{slot}', slotLabel(slot.id))}
                            title={t('creator.music.order.moveUp').replace('{slot}', slotLabel(slot.id))}
                          >
                            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                              <path d="M8 3 3 9h10z" fill="currentColor" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="service-tool"
                            disabled={!isServiceSongSlot(plan.slots[index + 1]?.id ?? '')}
                            onClick={() => moveSong(slot.id, 1)}
                            aria-label={t('creator.music.order.moveDown').replace('{slot}', slotLabel(slot.id))}
                            title={t('creator.music.order.moveDown').replace('{slot}', slotLabel(slot.id))}
                          >
                            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                              <path d="M8 13 3 7h10z" fill="currentColor" />
                            </svg>
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="service-tool service-tool-remove"
                        onClick={() => removeMoment(slot.id)}
                        aria-label={t('creator.music.order.remove').replace('{slot}', slotLabel(slot.id))}
                        title={t('creator.music.order.remove').replace('{slot}', slotLabel(slot.id))}
                        data-testid={`music-remove-${slot.id}`}
                      >
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                          <path
                            d="M4 4l8 8M12 4l-8 8"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    </span>
                  </div>
                  {row.filled ? (
                    <div className="service-song">
                      <SongCover src={song.artworkUrl} size={56} />
                      <div className="service-song-text">
                        <span className="service-song-title">{song.title || song.linkUrl}</span>
                        <span className="service-song-meta">
                          {[song.artist, song.albumTitle].filter(Boolean).join(', ')}
                        </span>
                        {song.audioAssetId ? (
                          <span className="service-song-film" data-testid={`music-film-badge-${slot.id}`}>
                            {song.beatGrid
                              ? t('creator.music.film.badgeBeat').replace(
                                  '{bpm}',
                                  String(Math.round(song.beatGrid.bpm)),
                                )
                              : t('creator.music.film.badgeNoBeat')}
                          </span>
                        ) : null}
                        <span className="service-song-actions">
                          <button
                            type="button"
                            className="service-link"
                            onClick={() => setDrawerSlot(slot.id)}
                          >
                            {t('creator.music.order.change')}
                          </button>
                          <button
                            type="button"
                            className="service-link"
                            onClick={() => setSlotSong(slot.id, emptySong())}
                          >
                            {t('creator.music.order.clear')}
                          </button>
                          {song.linkUrl && platform ? (
                            <a
                              className="service-link"
                              href={song.linkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {platform}
                            </a>
                          ) : null}
                        </span>
                      </div>
                      <span className="service-song-length">
                        {row.estimated ? '≈ ' : ''}
                        {formatSongLength(row.durationMs)}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="service-choose"
                      onClick={() => setDrawerSlot(slot.id)}
                      data-testid={`music-choose-${slot.id}`}
                    >
                      <span className="service-choose-plus" aria-hidden="true">
                        +
                      </span>
                      <span>
                        {t('creator.music.order.choose')}
                        <span className="sr-only">: {slotLabel(slot.id)}</span>
                      </span>
                    </button>
                  )}
                </li>
                {pauseRows(slot.id)}
                <li className="service-gap">
                  <button
                    type="button"
                    className="service-add-pause"
                    onClick={() => addSpeechPause(slot.id)}
                  >
                    {t('creator.music.addPauseAfter').replace('{slot}', slotLabel(slot.id))}
                  </button>
                </li>
                {isLastSong || (slot.id === 'opening' && serviceSongTotal === 0) ? addSongRow : null}
              </Fragment>
            );
          })}
          {!plan.slots.some((slot) => slot.id === 'farewell') ? (
            <li className="service-add-row">
              <button type="button" className="service-add" onClick={() => addMoment('farewell')}>
                + {t('creator.music.order.addExit')}
              </button>
            </li>
          ) : null}
        </ol>

        <section className="service-film" aria-labelledby="service-film-title">
          <div className="service-film-text">
            <h3 id="service-film-title" className="service-film-title">
              {t('creator.music.film.title')}
            </h3>
            <p className="service-film-body">
              {uploadedCount === 0
                ? t('creator.music.film.none')
                : uploadedCount === 1
                  ? t('creator.music.film.readyOne')
                  : t('creator.music.film.ready').replace('{count}', String(uploadedCount))}
            </p>
            {filmMessage.length > 0 ? (
              <div
                className={`service-film-result ${filmState === 'failed' ? 'is-failed' : ''}`}
                role={filmState === 'failed' ? 'alert' : 'status'}
                data-testid="music-film-result"
              >
                {filmMessage.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={uploadedCount === 0 || filmState === 'working'}
            onClick={() => void putSongsInFilm(plan)}
            data-testid="music-film-button"
          >
            {filmState === 'working' ? t('creator.music.film.working') : t('creator.music.film.button')}
          </button>
        </section>

        <footer className="service-foot">
          <span className="service-save" role="status" data-testid="music-director-status">
            {saveText}
          </span>
          {saveState === 'failed' ? (
            <button type="button" className="service-link" onClick={() => void persist(plan)}>
              {t('creator.music.retry')}
            </button>
          ) : null}
          <span className="service-foot-note">{t('creator.music.order.funeralNote')}</span>
        </footer>

        {tracks.length > 0 ? (
          <div className="service-dev">
            <label className="flex items-start gap-3 text-[14px]">
              <input
                type="checkbox"
                checked={plan.rightsConfirmed}
                onChange={(e) =>
                  changePlan((prev) => ({ ...prev, rightsConfirmed: e.target.checked }))
                }
              />
              <span>{t('creator.music.rights')}</span>
            </label>
            <Button
              variant="secondary"
              disabled={saveState === 'saving' || !plan.rightsConfirmed}
              onClick={() => void persist(plan, 'apply')}
            >
              {t('creator.music.addToFilm')}
            </Button>
            <p className="text-[13px] text-[color:var(--muted)] m-0">
              {applied
                ? t('creator.music.filmHasMusic').replace('{count}', String(clipCount))
                : hasTimeline
                  ? t('creator.music.applyHintFamily')
                  : t('creator.music.needFilmHint')}
            </p>
            {error ? (
              <p className="text-[14px] text-[color:var(--accent)] m-0" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <SongSearchDrawer
        open={drawerSlot !== null}
        locale={locale}
        slotLabel={drawerSlot ? slotLabel(drawerSlot) : ''}
        current={drawerCurrent}
        devTracks={tracks.map((track) => ({
          trackId: track.trackId,
          title: track.title,
          artistDisplay: track.artistDisplay,
          durationMs: track.durationMs,
          previewUrl: track.previewUrl,
        }))}
        onClose={() => setDrawerSlot(null)}
        onChoose={(song) => {
          if (drawerSlot) setSlotSong(drawerSlot, song);
          setDrawerSlot(null);
        }}
      />
    </div>
  );
}
