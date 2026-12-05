import {
  DEFAULT_FPS,
  IMAGE_DEFAULT_FRAMES,
  TITLE_DEFAULT_FRAMES,
  CHAPTER_DEFAULT_FRAMES,
  OUTRO_DEFAULT_FRAMES,
  VIDEO_MAX_FRAMES,
  parseTimelineContract,
  preferredTransitionForTheme,
  scaleImageDurationSeconds,
  secondsToFrames,
  totalDurationFrames,
  formatTimelineClock,
  type TimelineContract,
  type ThemeKey,
} from '@memorialvideo/contracts';
import { resolveCreatorThemeKey } from '@memorialvideo/domain';
import { isVideoMemory } from './ingest';
import { lifeSpanLabel } from './tribute-helpers';

/** Beta short-video cap (matches packages/media MAX_VIDEO_DURATION_MS). */
const CREATOR_MAX_VIDEO_DURATION_MS = 30_000;

export type TimelineTributeInput = {
  publicId: string;
  displayName: string;
  bornLabel: string;
  rememberedLabel: string;
  /** Canonical ThemeKey or legacy joyful/peaceful alias. */
  themeKey: ThemeKey | 'joyful' | 'peaceful' | string;
  openingTitle?: string;
  soundtrackTrackId?: string | null;
  musicRightsConfirmed?: boolean;
  locale?: 'en' | 'nl' | 'de' | 'fr' | 'es' | 'pt' | 'it' | 'pl';
  entitlement: { packageKey: string } | null;
  memories: Array<{
    id: string;
    title: string;
    imagePath: string;
    ingestStatus: string;
    contentType?: string;
    durationMs?: number;
    originalFilenameHint?: string;
    source?: string;
    reviewState?: string;
    purpose?: 'memory' | 'song';
  }>;
};

const CHAPTER_TITLE: Record<string, string> = {
  en: 'Cherished moments',
  nl: 'Dierbare momenten',
  de: 'Kostbare Momente',
  fr: 'Moments précieux',
  es: 'Momentos queridos',
  pt: 'Momentos queridos',
  it: 'Momenti preziosi',
  pl: 'Cenne chwile',
};

const PLACEHOLDER_TITLES = /^(new memory|shared memory|memory \d+)$/i;
const CAMERA_NAME = /^(img|dsc|dscn|dcim|pxl|mvimg|vid|mov|photo|image|screenshot|whatsapp image|signal|scan)[\s_-]?[\w\s().-]*$|^[\d\s_.-]+$/i;

/**
 * A caption shown in the film. Titles that are only the uploaded file name (IMG_4412, foto3) or a
 * placeholder are not shown: a memorial film should never display camera file names.
 */
export function filmCaptionForMemory(memory: { title: string; originalFilenameHint?: string }): string | undefined {
  const title = memory.title.trim();
  if (!title || PLACEHOLDER_TITLES.test(title) || CAMERA_NAME.test(title)) return undefined;
  const stem = (memory.originalFilenameHint ?? '').replace(/\.[^.]+$/, '');
  if (stem && title.replace(/[^a-zA-Z0-9._-]/g, '') === stem) return undefined;
  return title.slice(0, 180);
}

/** Frame length for a short video memory — probed duration when known, else photo default. */
export function videoMemoryDurationFrames(durationMs?: number): number {
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0) {
    const cappedMs = Math.min(durationMs, CREATOR_MAX_VIDEO_DURATION_MS);
    const frames = secondsToFrames(cappedMs / 1000, DEFAULT_FPS);
    return Math.min(VIDEO_MAX_FRAMES, Math.max(15, frames));
  }
  return IMAGE_DEFAULT_FRAMES;
}

function imageDurationFramesForTheme(themeKey: ThemeKey, readyCount: number): number {
  const baseSeconds =
    readyCount <= 5 ? 6 : readyCount <= 14 ? 4 : 3;
  const scaled = scaleImageDurationSeconds(themeKey, baseSeconds);
  return secondsToFrames(scaled, DEFAULT_FPS);
}

/**
 * Build a validated TimelineContract from ready memories.
 * Seed is derived from tribute id (stable; no Math.random during play/render).
 * Honors FilmStyleManifest transition + image pacing so style is unmistakable.
 */
export function buildTimelineFromTribute(tribute: TimelineTributeInput): TimelineContract | null {
  // Contributions only enter the film once the family chose "Add to film".
  const ready = tribute.memories.filter(
    (m) => m.ingestStatus === 'READY' && (m.source !== 'contributor' || m.reviewState === 'accepted'),
  );
  if (ready.length === 0) {
    return null;
  }

  const themeKey = resolveCreatorThemeKey(tribute.themeKey);
  const preferredTransition = preferredTransitionForTheme(themeKey);
  const imageFrames = imageDurationFramesForTheme(themeKey, ready.length);
  const seed = Number.parseInt(tribute.publicId.replace(/[^0-9a-f]/gi, '').slice(0, 8), 16) || 1;
  const span = lifeSpanLabel(tribute);
  const introTitle = tribute.openingTitle?.trim() || tribute.displayName;

  const scenes: TimelineContract['scenes'] = [
    {
      id: 'intro',
      type: 'intro',
      durationFrames: TITLE_DEFAULT_FRAMES,
      displayName: introTitle,
      lifeSpanLabel: span || undefined,
      transitionIn: 'fade',
      transitionOut: preferredTransition,
    },
    {
      id: 'chapter-1',
      type: 'chapter',
      durationFrames: CHAPTER_DEFAULT_FRAMES,
      title: CHAPTER_TITLE[tribute.locale ?? 'en'] ?? CHAPTER_TITLE.en,
      transitionIn: preferredTransition,
      transitionOut: preferredTransition,
    },
  ];

  for (const [index, memory] of ready.entries()) {
    if ((memory.contentType ?? '').startsWith('audio/') || memory.purpose === 'song') {
      continue;
    }
    const caption = filmCaptionForMemory(memory);
    const transitionIn = index === 0 ? preferredTransition : preferredTransition === 'none' ? 'fade' : preferredTransition;
    if (
      isVideoMemory({
        contentType: memory.contentType,
        originalFilenameHint: memory.originalFilenameHint,
      })
    ) {
      scenes.push({
        id: `video-${memory.id}`,
        type: 'video',
        durationFrames: videoMemoryDurationFrames(memory.durationMs),
        asset: {
          assetId: memory.id,
          src: memory.imagePath,
        },
        caption,
        transitionIn,
        transitionOut: preferredTransition === 'dissolve' ? 'fade' : preferredTransition,
      });
      continue;
    }
    scenes.push({
      id: `image-${memory.id}`,
      type: 'image',
      durationFrames: imageFrames,
      asset: {
        assetId: memory.id,
        src: memory.imagePath,
      },
      caption,
      transitionIn,
      transitionOut: preferredTransition === 'dissolve' ? 'fade' : preferredTransition,
      crop: { focalX: 0.5, focalY: 0.5, zoom: 1 },
    });
  }

  scenes.push({
    id: 'outro',
    type: 'outro',
    durationFrames: OUTRO_DEFAULT_FRAMES,
    closingLine: 'Always remembered.',
    transitionIn: preferredTransition,
    transitionOut: 'none',
  });

  const music =
    tribute.soundtrackTrackId && tribute.musicRightsConfirmed
      ? {
          trackId: tribute.soundtrackTrackId,
          // Local development bed — Remotion encode rewrites/publishes real bytes when rendering.
          src: 'creator-assets/bed.wav',
          fadeInFrames: 30,
          fadeOutFrames: 45,
        }
      : undefined;

  return parseTimelineContract({
    schemaVersion: 1,
    fps: 30,
    width: 1920,
    height: 1080,
    seed,
    locale: tribute.locale ?? 'en',
    themeKey,
    styleManifestVersion: 1,
    watermark: !tribute.entitlement,
    displayName: tribute.displayName,
    scenes,
    music,
  });
}

/**
 * Apply persisted film choices onto an existing TimelineContract without rearranging scenes.
 */
export function applyFilmChoicesToTimeline(
  timeline: TimelineContract,
  tribute: Pick<
    TimelineTributeInput,
    'themeKey' | 'openingTitle' | 'displayName' | 'soundtrackTrackId' | 'musicRightsConfirmed' | 'locale' | 'entitlement'
  >,
): TimelineContract {
  const themeKey = resolveCreatorThemeKey(tribute.themeKey);
  const preferredTransition = preferredTransitionForTheme(themeKey);
  const introTitle = tribute.openingTitle?.trim() || tribute.displayName;
  const scenes = timeline.scenes.map((scene) => {
    if (scene.type === 'intro') {
      return { ...scene, displayName: introTitle };
    }
    // Keep family-edited transitions; only seed preferred style on scenes still at defaults.
    if (
      (scene.type === 'image' || scene.type === 'video' || scene.type === 'chapter') &&
      (scene.transitionIn === 'fade' || scene.transitionIn === 'dissolve')
    ) {
      return { ...scene, transitionIn: preferredTransition };
    }
    return scene;
  });
  const music =
    tribute.soundtrackTrackId && tribute.musicRightsConfirmed
      ? {
          trackId: tribute.soundtrackTrackId,
          src: timeline.music?.src ?? 'creator-assets/bed.wav',
          fadeInFrames: timeline.music?.fadeInFrames ?? 30,
          fadeOutFrames: timeline.music?.fadeOutFrames ?? 45,
        }
      : undefined;
  return parseTimelineContract({
    ...timeline,
    themeKey,
    locale: tribute.locale ?? timeline.locale,
    watermark: !tribute.entitlement,
    displayName: tribute.displayName,
    scenes,
    music,
    // Preserve AudioMixContract when film choices change (ceremony music apply).
    audio: timeline.audio ?? undefined,
  });
}

export function timelineClock(timeline: TimelineContract): { totalLabel: string; totalFrames: number } {
  const totalFrames = totalDurationFrames(timeline);
  return { totalFrames, totalLabel: formatTimelineClock(totalFrames, timeline.fps) };
}

export function chapterLabels(timeline: TimelineContract): string[] {
  const chapters = timeline.scenes.filter((s) => s.type === 'chapter');
  if (chapters.length === 0) {
    return [`01  ${CHAPTER_TITLE[timeline.locale] ?? CHAPTER_TITLE.en}`];
  }
  return chapters.map((c, i) => {
    if (c.type !== 'chapter') {
      return `${String(i + 1).padStart(2, '0')}  ${CHAPTER_TITLE[timeline.locale] ?? CHAPTER_TITLE.en}`;
    }
    // The automatic chapter title follows the film's language, also after a language change.
    const automatic = Object.values(CHAPTER_TITLE).includes(c.title);
    const title = automatic ? (CHAPTER_TITLE[timeline.locale] ?? c.title) : c.title;
    return `${String(i + 1).padStart(2, '0')}  ${title}`;
  });
}

/**
 * Put one accepted memory into an existing film (before the closing scene) or take it out again.
 * Returns the same object when nothing changes.
 */
export function withMemoryInFilm(
  timeline: TimelineContract,
  memory: TimelineTributeInput['memories'][number],
  include: boolean,
): TimelineContract {
  const isMedia = (scene: TimelineContract['scenes'][number]) =>
    (scene.type === 'image' || scene.type === 'video') && scene.asset.assetId === memory.id;
  const present = timeline.scenes.some(isMedia);
  if (!include) {
    if (!present) return timeline;
    const kept = timeline.scenes.filter((scene) => !isMedia(scene));
    return kept.length > 0 ? { ...timeline, scenes: kept } : timeline;
  }
  if (
    present ||
    memory.ingestStatus !== 'READY' ||
    (memory.contentType ?? '').startsWith('audio/') ||
    memory.purpose === 'song'
  ) {
    return timeline;
  }
  const template = timeline.scenes.find((scene) => scene.type === 'image');
  const transition = template?.transitionIn ?? 'fade';
  const caption = filmCaptionForMemory(memory);
  const scene: TimelineContract['scenes'][number] = isVideoMemory({
    contentType: memory.contentType,
    originalFilenameHint: memory.originalFilenameHint,
  })
    ? {
        id: `video-${memory.id}`,
        type: 'video',
        durationFrames: videoMemoryDurationFrames(memory.durationMs),
        asset: { assetId: memory.id, src: memory.imagePath },
        caption,
        transitionIn: transition,
        transitionOut: transition === 'dissolve' ? 'fade' : transition,
      }
    : {
        id: `image-${memory.id}`,
        type: 'image',
        durationFrames: template?.durationFrames ?? IMAGE_DEFAULT_FRAMES,
        asset: { assetId: memory.id, src: memory.imagePath },
        caption,
        transitionIn: transition,
        transitionOut: template?.transitionOut ?? 'fade',
        crop: { focalX: 0.5, focalY: 0.5, zoom: 1 },
      };
  const outroIndex = timeline.scenes.findIndex((existing) => existing.type === 'outro');
  const scenes = [...timeline.scenes];
  scenes.splice(outroIndex === -1 ? scenes.length : outroIndex, 0, scene);
  return { ...timeline, scenes };
}
