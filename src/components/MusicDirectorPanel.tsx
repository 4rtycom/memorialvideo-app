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

/** Matches the plan contract (speechPauses max 12). */
const MAX_SPEECH_PAUSES = 12;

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
  const [menuSlot, setMenuSlot] = useState<MusicDirectorSlotId | null>(null);
  const [dragId, setDragId] = useState<MusicDirectorSlotId | null>(null);
  const [dropId, setDropId] = useState<MusicDirectorSlotId | null>(null);
  const [familyName, setFamilyName] = useState(displayName);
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
        if (director.displayName) {
          setFamilyName(director.displayName);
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
      lines.push(t('creator.music.film.autoFollow'));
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

  const serviceSongTotal = plan.slots.filter((slot) => isServiceSongSlot(slot.id)).length;
  const covers = order
    .map((row) => row.slot.song.artworkUrl)
    .filter((url): url is string => Boolean(url))
    .slice(0, 4);
  const filledMinutes = Math.round(totalMs / 60_000);
  const includedLabel = `${includedMinutes}:00`;

  const saveText =
    saveState === 'saving'
      ? t('creator.music.order.saving')
      : saveState === 'saved'
        ? t('creator.music.order.saved')
        : saveState === 'failed'
          ? t('creator.music.order.saveFailed')
          : '';

  function pauseRows(slotId: MusicDirectorSlotId | null) {
    return pausesAfter(slotId).map((pause) => (
      <li key={pause.id} className="album-pause" data-testid="service-pause">
        <span className="album-pause-line" aria-hidden="true" />
        <label className="album-pause-label">
          <span className="sr-only">{t('creator.music.order.pauseName')}</span>
          <input
            value={pause.label}
            maxLength={120}
            onChange={(event) => renameSpeechPause(pause.id, event.target.value)}
            size={Math.max(8, Math.min(40, pause.label.length + 1))}
          />
        </label>
        <span className="album-pause-line" aria-hidden="true" />
        <button
          type="button"
          className="album-icon-button album-pause-remove"
          onClick={() => removeSpeechPause(pause.id)}
          aria-label={`${t('creator.music.removePause')}: ${pause.label}`}
          title={t('creator.music.removePause')}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </li>
    ));
  }

  function rowMenuItems(slotId: MusicDirectorSlotId, index: number, filled: boolean) {
    const isSong = isServiceSongSlot(slotId);
    const canUp = isSong && isServiceSongSlot(plan!.slots[index - 1]?.id ?? '');
    const canDown = isSong && isServiceSongSlot(plan!.slots[index + 1]?.id ?? '');
    const items: Array<{ key: string; label: string; run: () => void; danger?: boolean }> = [
      {
        key: 'choose',
        label: filled ? t('creator.music.order.change') : t('creator.music.order.choose'),
        run: () => setDrawerSlot(slotId),
      },
    ];
    // Several pauses may follow one song (e.g. two speeches); the contract allows twelve in all.
    const pausesLeft = plan!.speechPauses.length < MAX_SPEECH_PAUSES;
    if (pausesLeft && index === 0) {
      items.push({
        key: 'pause-before',
        label: t('creator.music.album.pauseBefore').replace('{slot}', slotLabel(slotId)),
        run: () => addSpeechPause(null),
      });
    }
    if (pausesLeft) {
      items.push({
        key: 'pause',
        label: t('creator.music.addPauseAfter').replace('{slot}', slotLabel(slotId)),
        run: () => addSpeechPause(slotId),
      });
    }
    if (canUp) items.push({ key: 'up', label: t('creator.music.order.up'), run: () => moveSong(slotId, -1) });
    if (canDown) items.push({ key: 'down', label: t('creator.music.order.down'), run: () => moveSong(slotId, 1) });
    const link = plan!.slots[index]?.song.linkUrl;
    const platform = plan!.slots[index]?.song.linkPlatform;
    if (filled && link && platform && PLATFORM_NAMES[platform]) {
      items.push({
        key: 'open',
        label: t('creator.music.album.openIn').replace('{platform}', PLATFORM_NAMES[platform]!),
        run: () => window.open(link, '_blank', 'noopener,noreferrer'),
      });
    }
    if (filled) {
      items.push({ key: 'clear', label: t('creator.music.order.clear'), run: () => setSlotSong(slotId, emptySong()) });
    }
    items.push({
      key: 'remove',
      label: t('creator.music.order.remove').replace('{slot}', slotLabel(slotId)),
      run: () => removeMoment(slotId),
      danger: true,
    });
    return items;
  }

  function onRowDrop(targetId: MusicDirectorSlotId) {
    const sourceId = dragId;
    setDragId(null);
    setDropId(null);
    if (!sourceId || sourceId === targetId) return;
    changePlan((prev) => {
      const slots = [...prev.slots];
      const from = slots.findIndex((slot) => slot.id === sourceId);
      const to = slots.findIndex((slot) => slot.id === targetId);
      if (from < 0 || to < 0) return prev;
      const [moved] = slots.splice(from, 1);
      slots.splice(to, 0, moved!);
      return { ...prev, slotsCustomized: true, slots: slots.map((slot, order) => ({ ...slot, order })) };
    });
  }

  const hasOpening = plan.slots.some((slot) => slot.id === 'opening');
  const hasFarewell = plan.slots.some((slot) => slot.id === 'farewell');

  return (
    <div className="grid gap-5" data-testid="music-director-panel">
      <section className="album" aria-labelledby="album-title">
        <header className="album-head">
          <div className={`album-cover album-cover-${Math.max(1, covers.length === 4 ? 4 : 1)}`} aria-hidden="true">
            {covers.length === 4 ? (
              covers.map((url) => <SongCover key={url} src={url} size={88} />)
            ) : covers.length > 0 ? (
              <SongCover src={covers[0]!} size={176} />
            ) : (
              <span className="album-cover-empty">♪</span>
            )}
          </div>
          <div className="album-head-text">
            <h2 id="album-title" className="album-title">
              {t('creator.music.album.title')}
            </h2>
            {familyName ? (
              <p className="album-subtitle">{t('creator.music.album.for').replace('{name}', familyName)}</p>
            ) : null}
            <p className="album-meta" data-testid="music-projected-length" role="status">
              {t(filledCount === 1 ? 'creator.music.album.metaOne' : 'creator.music.album.meta')
                .replace('{count}', String(filledCount))
                .replace('{used}', `${anyEstimated ? '≈ ' : ''}${filledMinutes}`)
                .replace('{max}', String(includedMinutes))}
            </p>
            <div
              className={`album-ribbon ${overIncluded ? 'is-over' : ''}`}
              aria-hidden="true"
              title={`${formatSongLength(totalMs) || '0:00'} / ${includedLabel}`}
            >
              {order
                .filter((row) => row.filled)
                .map((row) => (
                  <span
                    key={row.slot.id}
                    className={`album-ribbon-part ${row.estimated ? 'is-estimate' : ''}`}
                    style={{ width: `${Math.min(100, (row.durationMs / includedMs) * 100)}%` }}
                  />
                ))}
            </div>
            {overIncluded ? (
              <p className="album-warning" role="alert">
                {t('creator.music.projectedUpgrade').replace('{minutes}', String(includedMinutes))}
              </p>
            ) : null}
            <div className="album-actions">
              <button
                type="button"
                className="album-primary"
                onClick={() => addMoment('song')}
                disabled={serviceSongTotal >= MAX_SERVICE_SONGS}
                data-testid="music-add-song"
              >
                <span aria-hidden="true">+</span> {t('creator.music.order.addSong')}
              </button>
              <button
                type="button"
                className="album-secondary"
                disabled={uploadedCount === 0 || filmState === 'working'}
                onClick={() => void putSongsInFilm(plan)}
                data-testid="music-film-button"
                title={uploadedCount === 0 ? t('creator.music.film.none') : undefined}
              >
                <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                  <path d="M7 15.5V5l9-2v10.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
                  <circle cx="5" cy="15.5" r="2" fill="currentColor" />
                  <circle cx="14" cy="13.5" r="2" fill="currentColor" />
                </svg>
                {filmState === 'working' ? t('creator.music.film.working') : t('creator.music.film.button')}
              </button>
            </div>
            <p className="album-film-note">
              {uploadedCount === 0
                ? t('creator.music.film.none')
                : uploadedCount === 1
                  ? t('creator.music.film.readyOne')
                  : t('creator.music.film.ready').replace('{count}', String(uploadedCount))}
            </p>
            {filmMessage.length > 0 ? (
              <div
                className={`album-film-result ${filmState === 'failed' ? 'is-failed' : ''}`}
                role={filmState === 'failed' ? 'alert' : 'status'}
                data-testid="music-film-result"
              >
                {filmMessage.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        <div className="album-list-head" aria-hidden="true">
          <span />
          <span>{t('creator.music.album.colSong')}</span>
          <span>{t('creator.music.album.colMoment')}</span>
          <span className="album-col-time">{t('creator.music.album.colStart')}</span>
          <span className="album-col-time">{t('creator.music.album.colLength')}</span>
          <span />
        </div>

        <ol className="album-list">
          {!hasOpening ? (
            <li className="album-add-row">
              <button type="button" className="album-text-button" onClick={() => addMoment('opening')}>
                + {t('creator.music.order.addEntrance')}
              </button>
            </li>
          ) : null}
          {pauseRows(null)}
          {order.map((row, index) => {
            const { slot } = row;
            const song = slot.song;
            const isSong = isServiceSongSlot(slot.id);
            const menuOpen = menuSlot === slot.id;
            return (
              <Fragment key={slot.id}>
                <li
                  className={`album-row ${row.filled ? 'is-filled' : 'is-empty'} ${
                    dropId === slot.id && dragId !== slot.id ? 'is-drop' : ''
                  } ${dragId === slot.id ? 'is-dragging' : ''}`}
                  data-testid={`music-slot-${slot.id}`}
                  onDragOver={(event) => {
                    if (!dragId || !isSong) return;
                    event.preventDefault();
                    if (dropId !== slot.id) setDropId(slot.id);
                  }}
                  onDragLeave={() => {
                    if (dropId === slot.id) setDropId(null);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (isSong) onRowDrop(slot.id);
                  }}
                >
                  <span
                    className={`album-handle ${isSong ? '' : 'is-fixed'}`}
                    draggable={isSong}
                    onDragStart={(event) => {
                      setDragId(slot.id);
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', slot.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setDropId(null);
                    }}
                    title={isSong ? t('creator.music.album.drag') : undefined}
                    aria-hidden="true"
                  >
                    {isSong ? (
                      <svg viewBox="0 0 12 16" width="10" height="14">
                        <circle cx="3" cy="3" r="1.4" fill="currentColor" />
                        <circle cx="9" cy="3" r="1.4" fill="currentColor" />
                        <circle cx="3" cy="8" r="1.4" fill="currentColor" />
                        <circle cx="9" cy="8" r="1.4" fill="currentColor" />
                        <circle cx="3" cy="13" r="1.4" fill="currentColor" />
                        <circle cx="9" cy="13" r="1.4" fill="currentColor" />
                      </svg>
                    ) : null}
                  </span>

                  <button
                    type="button"
                    className="album-song"
                    onClick={() => setDrawerSlot(slot.id)}
                    data-testid={row.filled ? undefined : `music-choose-${slot.id}`}
                    aria-label={
                      row.filled
                        ? `${slotLabel(slot.id)}: ${song.title}. ${t('creator.music.order.change')}`
                        : `${slotLabel(slot.id)}: ${t('creator.music.order.choose')}`
                    }
                  >
                    {row.filled ? (
                      <SongCover src={song.artworkUrl} size={44} />
                    ) : (
                      <span className="album-plus" aria-hidden="true">
                        +
                      </span>
                    )}
                    <span className="album-song-text">
                      <span className="album-song-moment">{slotLabel(slot.id)}</span>
                      <span className="album-song-title">
                        {row.filled ? song.title || song.linkUrl : t('creator.music.order.choose')}
                      </span>
                      {row.filled ? (
                        <span className="album-song-artist">
                          {song.audioAssetId ? (
                            <span
                              className="album-film-dot"
                              data-testid={`music-film-badge-${slot.id}`}
                              title={
                                song.beatGrid
                                  ? t('creator.music.film.badgeBeat').replace('{bpm}', String(Math.round(song.beatGrid.bpm)))
                                  : t('creator.music.film.badgeNoBeat')
                              }
                            >
                              {song.beatGrid
                                ? t('creator.music.film.badgeBeat').replace('{bpm}', String(Math.round(song.beatGrid.bpm)))
                                : t('creator.music.film.badgeNoBeat')}
                            </span>
                          ) : null}
                          {[song.artist, song.albumTitle].filter(Boolean).join(', ')}
                        </span>
                      ) : null}
                    </span>
                  </button>

                  <span className="album-moment">{slotLabel(slot.id)}</span>
                  <span className="album-time album-start">
                    {row.filled ? formatSongLength(row.startMs) || '0:00' : ''}
                  </span>
                  <span className="album-time">
                    {row.filled ? `${row.estimated ? '≈ ' : ''}${formatSongLength(row.durationMs)}` : ''}
                  </span>

                  <div className="album-menu-wrap">
                    <button
                      type="button"
                      className="album-icon-button"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      aria-label={t('creator.music.album.more').replace('{slot}', slotLabel(slot.id))}
                      onClick={() => setMenuSlot(menuOpen ? null : slot.id)}
                      data-testid={`music-menu-${slot.id}`}
                    >
                      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                        <circle cx="4" cy="10" r="1.7" fill="currentColor" />
                        <circle cx="10" cy="10" r="1.7" fill="currentColor" />
                        <circle cx="16" cy="10" r="1.7" fill="currentColor" />
                      </svg>
                    </button>
                    {menuOpen ? (
                      <RowMenu
                        items={rowMenuItems(slot.id, index, row.filled)}
                        onClose={() => setMenuSlot(null)}
                      />
                    ) : null}
                  </div>
                </li>
                {pauseRows(slot.id)}
              </Fragment>
            );
          })}
          {!hasFarewell ? (
            <li className="album-add-row">
              <button type="button" className="album-text-button" onClick={() => addMoment('farewell')}>
                + {t('creator.music.order.addExit')}
              </button>
            </li>
          ) : null}
        </ol>

        <footer className="album-foot">
          <span className="album-save" role="status" data-testid="music-director-status">
            {saveText}
          </span>
          {saveState === 'failed' ? (
            <button type="button" className="album-text-button" onClick={() => void persist(plan)}>
              {t('creator.music.retry')}
            </button>
          ) : null}
          <span className="album-foot-note">{t('creator.music.order.funeralNote')}</span>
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

      {!compact ? (
        <Card className="!p-7">
          <h2 className="serif text-[26px] m-0 mb-1">{t('creator.music.opening')}</h2>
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

/** Small accessible pop-up menu for a track row. */
function RowMenu({
  items,
  onClose,
}: {
  items: Array<{ key: string; label: string; run: () => void; danger?: boolean }>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLButtonElement>('button');
    first?.focus();
    function onPointer(event: PointerEvent) {
      if (ref.current && !ref.current.parentElement?.contains(event.target as Node)) onClose();
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [onClose]);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      (ref.current?.parentElement?.querySelector('button') as HTMLButtonElement | null)?.focus();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[(index + 1) % buttons.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      buttons[(index - 1 + buttons.length) % buttons.length]?.focus();
    } else if (event.key === 'Tab') {
      onClose();
    }
  }

  return (
    <div ref={ref} className="album-menu" role="menu" onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          className={`album-menu-item ${item.danger ? 'is-danger' : ''}`}
          data-testid={`music-menu-item-${item.key}`}
          onClick={() => {
            onClose();
            item.run();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
