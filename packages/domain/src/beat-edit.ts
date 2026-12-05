import {
  DEFAULT_FPS,
  IMAGE_MAX_FRAMES,
  IMAGE_MIN_FRAMES,
  TIMELINE_MAX_FRAMES,
  VIDEO_MAX_FRAMES,
  type AudioMixContract,
  type MixAudioTrack,
  type TimelineContract,
  type TimelineScene,
} from '@memorialvideo/contracts';

import { ensureAudioMix, withAudioMix } from './audio-mix';

/**
 * Beat-synced edit: lay the family's songs end to end under the film and move
 * every cut onto a bar line, so photos change with the music.
 *
 * Images stay within the timeline contract (2-8 s). Titles, quotes and the
 * closing card keep roughly their length; videos may be shortened to end on a
 * bar, never stretched. When a song has no usable bar grid, cuts fall on a
 * steady 4-second grid instead.
 */

export type FilmSong = {
  /** Stable id (the Music Director slot id). */
  id: string;
  src: string;
  assetId: string;
  durationMs: number;
  /** Bar starts within the song (ms). Null when the analysis was not usable. */
  barsMs: number[] | null;
};

export type BeatEditReport = {
  songCount: number;
  musicFrames: number;
  filmFrames: number;
  cuts: number;
  cutsOnBeat: number;
  /** The film runs longer than the music (too many photos for the songs). */
  musicEndsEarly: boolean;
  /** The music was cut at the end of the film (too few photos for the songs). */
  musicTrimmed: boolean;
};

const MS_PER_FRAME = 1000 / DEFAULT_FPS;
const FALLBACK_GRID_MS = 4000;
const IMAGE_MIN_MS = IMAGE_MIN_FRAMES * MS_PER_FRAME;
const IMAGE_MAX_MS = IMAGE_MAX_FRAMES * MS_PER_FRAME;

function toFrames(ms: number): number {
  return Math.max(1, Math.round(ms / MS_PER_FRAME));
}

/** Target length for non-photo scenes (ms). */
function fixedTargetMs(scene: TimelineScene): number {
  switch (scene.type) {
    case 'intro':
      return 4000;
    case 'chapter':
      return 3000;
    case 'quote':
      return 4500;
    case 'outro':
      return 5000;
    case 'video':
      return scene.durationFrames * MS_PER_FRAME;
    default:
      return scene.durationFrames * MS_PER_FRAME;
  }
}

/** All bar lines of all songs on the film's clock, plus each song start. */
export function buildCutGrid(songs: readonly FilmSong[]): { gridMs: number[]; musicMs: number } {
  const grid: number[] = [];
  let offset = 0;
  for (const song of songs) {
    grid.push(offset);
    const bars =
      song.barsMs && song.barsMs.length > 1
        ? song.barsMs
        : Array.from({ length: Math.floor(song.durationMs / FALLBACK_GRID_MS) }, (_, i) => i * FALLBACK_GRID_MS);
    for (const bar of bars) {
      if (bar > 0 && bar < song.durationMs) grid.push(offset + bar);
    }
    offset += song.durationMs;
  }
  grid.push(offset);
  const unique = [...new Set(grid.map((ms) => Math.round(ms)))].sort((a, b) => a - b);
  return { gridMs: unique, musicMs: offset };
}

/** Grid point in [lo, hi] closest to target, or null. */
function snap(grid: readonly number[], target: number, lo: number, hi: number): number | null {
  let best: number | null = null;
  let bestDist = Infinity;
  // Binary search for the first point >= lo.
  let left = 0;
  let right = grid.length;
  while (left < right) {
    const mid = (left + right) >> 1;
    if (grid[mid]! < lo) left = mid + 1;
    else right = mid;
  }
  for (let i = left; i < grid.length && grid[i]! <= hi; i += 1) {
    const dist = Math.abs(grid[i]! - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = grid[i]!;
    }
  }
  return best;
}

export function beatSyncTimeline(
  timeline: TimelineContract,
  songs: readonly FilmSong[],
  options: { declaredAt?: string } = {},
): { timeline: TimelineContract; report: BeatEditReport } {
  if (songs.length === 0) {
    throw new Error('no_songs');
  }
  const { gridMs, musicMs: rawMusicMs } = buildCutGrid(songs);
  const musicMs = Math.min(rawMusicMs, TIMELINE_MAX_FRAMES * MS_PER_FRAME);
  const scenes = timeline.scenes;
  const imageCount = scenes.filter((scene) => scene.type === 'image').length;
  const fixedTotal = scenes
    .filter((scene) => scene.type !== 'image')
    .reduce((sum, scene) => sum + fixedTargetMs(scene), 0);

  let cursor = 0;
  let remainingImages = imageCount;
  let remainingFixed = fixedTotal;
  let cuts = 0;
  let cutsOnBeat = 0;
  const gridSet = new Set(gridMs);
  const nextScenes: TimelineScene[] = [];

  scenes.forEach((scene, index) => {
    const isLast = index === scenes.length - 1;
    let lo: number;
    let hi: number;
    let target: number;
    if (scene.type === 'image') {
      const share = (musicMs - cursor - remainingFixed) / Math.max(1, remainingImages);
      target = Math.min(IMAGE_MAX_MS, Math.max(IMAGE_MIN_MS, share));
      lo = IMAGE_MIN_MS;
      hi = IMAGE_MAX_MS;
      remainingImages -= 1;
    } else if (scene.type === 'video') {
      const natural = scene.durationFrames * MS_PER_FRAME;
      target = natural;
      lo = Math.max(MS_PER_FRAME, natural * 0.75);
      hi = natural;
      remainingFixed -= natural;
    } else {
      const wanted = fixedTargetMs(scene);
      target = wanted;
      lo = wanted * 0.6;
      hi = wanted * 1.6;
      remainingFixed -= wanted;
      // The closing card ends with the music when that is within reach.
      if (isLast && musicMs - cursor >= lo && musicMs - cursor <= wanted * 3) {
        target = musicMs - cursor;
        hi = Math.max(hi, target);
      }
    }
    const snapped = snap(gridMs, cursor + target, cursor + lo, cursor + hi);
    let end = snapped ?? cursor + target;
    if (scene.type === 'image') {
      end = Math.min(cursor + IMAGE_MAX_MS, Math.max(cursor + IMAGE_MIN_MS, end));
    }
    // Round the absolute end time, not the length, so rounding never accumulates.
    let frames = Math.max(1, Math.round(end / MS_PER_FRAME) - Math.round(cursor / MS_PER_FRAME));
    if (scene.type === 'image') {
      frames = Math.min(IMAGE_MAX_FRAMES, Math.max(IMAGE_MIN_FRAMES, frames));
    } else if (scene.type === 'video') {
      frames = Math.min(scene.durationFrames, Math.max(1, frames));
    } else {
      frames = Math.min(VIDEO_MAX_FRAMES, frames);
    }
    const endMs = cursor + frames * MS_PER_FRAME;
    cuts += 1;
    // A cut counts as on the beat when it lands within one frame of a bar line.
    const nearest = snap(gridMs, endMs, endMs - MS_PER_FRAME, endMs + MS_PER_FRAME);
    if (nearest !== null || gridSet.has(Math.round(endMs))) cutsOnBeat += 1;
    cursor = endMs;
    nextScenes.push({ ...scene, durationFrames: frames } as TimelineScene);
  });

  // Keep the film inside the contract maximum.
  let filmFrames = nextScenes.reduce((sum, scene) => sum + scene.durationFrames, 0);
  while (filmFrames > TIMELINE_MAX_FRAMES && nextScenes.length > 1) {
    const removed = nextScenes.splice(nextScenes.length - 2, 1)[0]!;
    filmFrames -= removed.durationFrames;
  }

  // Music: songs end to end from the first frame, trimmed at the end of the film.
  const clips: MixAudioTrack['clips'] = [];
  let startFrame = 0;
  let musicTrimmed = false;
  for (const [i, song] of songs.entries()) {
    if (startFrame >= filmFrames) {
      musicTrimmed = true;
      break;
    }
    const songFrames = toFrames(song.durationMs);
    const available = filmFrames - startFrame;
    const durationFrames = Math.min(songFrames, available);
    const trimmed = durationFrames < songFrames;
    if (trimmed) musicTrimmed = true;
    clips.push({
      id: `clip_song_${song.id}`,
      src: song.src,
      assetId: song.assetId,
      startFrame,
      durationFrames,
      gainDb: 0,
      fadeInFrames: i === 0 ? 0 : 6,
      fadeOutFrames: trimmed ? Math.min(90, durationFrames) : Math.min(15, durationFrames),
    });
    startFrame += songFrames;
  }
  const musicFrames = Math.min(toFrames(musicMs), filmFrames);

  const base: AudioMixContract = ensureAudioMix(timeline);
  const musicTrack: MixAudioTrack = {
    id: 'trk_music',
    kind: 'music',
    labelKey: 'audio.track.family_songs',
    muted: false,
    gainDb: -3,
    licensed: false,
    rights: {
      source: 'user_uploaded_commercial',
      syntheticOrRightsCleared: true,
      commercialUploadAllowed: true,
      declaredAt: options.declaredAt,
      noteKey: 'music.family_upload.private_use',
    },
    clips,
  };
  const mix: AudioMixContract = {
    ...base,
    tracks: [...base.tracks.filter((track) => track.kind !== 'music'), musicTrack],
    beatAwareEditing: { available: true, reason: 'family_songs_bar_grid_v1' },
  };

  const { music: _legacyMusic, ...rest } = timeline;
  void _legacyMusic;
  const next = withAudioMix({ ...rest, scenes: nextScenes }, mix);

  return {
    timeline: next,
    report: {
      songCount: clips.length,
      musicFrames,
      filmFrames,
      cuts,
      cutsOnBeat,
      musicEndsEarly: toFrames(musicMs) < filmFrames,
      musicTrimmed,
    },
  };
}
