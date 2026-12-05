import type { MusicDirectorPlan, TimelineContract, TimelineScene } from '@memorialvideo/contracts';
import { VIDEO_MAX_FRAMES } from '@memorialvideo/contracts';
import {
  beatSyncTimeline,
  ensureAudioMix,
  isPlausibleBarGrid,
  type BeatEditReport,
  type FilmSong,
} from '@memorialvideo/domain';

/** The mix marker `beatSyncTimeline` leaves: this film follows the family's own songs. */
export const FAMILY_SONGS_SYNC_REASON = 'family_songs_bar_grid_v1';

const MS_PER_FRAME = 1000 / 30;
const STORED_SONG_STATES = new Set(['UPLOADED', 'VALIDATING', 'PROCESSING', 'READY']);

type SongMemory = {
  id: string;
  purpose?: 'memory' | 'song';
  ingestStatus: string;
  rightsConfirmed?: boolean;
  durationMs?: number;
};

export type FamilyFilmInput = {
  publicId: string;
  memories: readonly SongMemory[];
  musicDirectorPlan?: MusicDirectorPlan | null;
};

/** The family's uploaded songs, in service order, that can play in the film. */
export function familyFilmSongs(tribute: FamilyFilmInput, plan: MusicDirectorPlan | null | undefined): FilmSong[] {
  const songs: FilmSong[] = [];
  for (const slot of plan?.slots ?? []) {
    const assetId = slot.song.audioAssetId;
    if (!assetId) continue;
    const memory = tribute.memories.find((item) => item.id === assetId);
    // Bytes are verified once the upload completes; songs need no further processing.
    if (
      !memory ||
      memory.purpose !== 'song' ||
      !STORED_SONG_STATES.has(memory.ingestStatus) ||
      memory.rightsConfirmed !== true
    ) {
      continue;
    }
    const durationMs = slot.song.durationMs;
    if (!durationMs || durationMs <= 0) continue;
    const grid = slot.song.beatGrid;
    const barsMs =
      grid && isPlausibleBarGrid({ bpm: grid.bpm, barsMs: grid.barsMs, durationMs }) ? grid.barsMs : null;
    songs.push({ id: slot.id, src: `/api/media/${tribute.publicId}/${assetId}`, assetId, durationMs, barsMs });
  }
  return songs;
}

/**
 * Beat sync may shorten clips. Before syncing again, give every clip its full
 * length back, so repeated syncs never keep shortening the same clip.
 */
export function withNaturalVideoLengths(timeline: TimelineContract, memories: readonly SongMemory[]): TimelineContract {
  let changed = false;
  const scenes = timeline.scenes.map((scene): TimelineScene => {
    if (scene.type !== 'video') return scene;
    const fromAsset = scene.asset.durationFrames;
    const memory = memories.find((item) => item.id === scene.asset.assetId);
    const fromMemory = memory?.durationMs ? Math.round(memory.durationMs / MS_PER_FRAME) : undefined;
    const natural = Math.min(VIDEO_MAX_FRAMES, fromAsset ?? fromMemory ?? scene.durationFrames);
    if (natural <= 0 || natural === scene.durationFrames) return scene;
    changed = true;
    return { ...scene, durationFrames: natural };
  });
  return changed ? { ...timeline, scenes } : timeline;
}

/** Cut the film to the family's songs. Null when there is nothing to play. */
export function syncFilmToFamilySongs(
  tribute: FamilyFilmInput,
  timeline: TimelineContract,
  plan: MusicDirectorPlan | null | undefined,
  declaredAt: string,
): { timeline: TimelineContract; report: BeatEditReport; songCount: number } | null {
  const songs = familyFilmSongs(tribute, plan);
  if (songs.length === 0) return null;
  const result = beatSyncTimeline(withNaturalVideoLengths(timeline, tribute.memories), songs, { declaredAt });
  return { ...result, songCount: songs.length };
}

export function followsFamilySongs(timeline: TimelineContract | null | undefined): boolean {
  if (!timeline) return false;
  return ensureAudioMix(timeline).beatAwareEditing?.reason === FAMILY_SONGS_SYNC_REASON;
}

/** Scene order and content without lengths: what the family changes when they edit photos. */
function sceneSignature(timeline: TimelineContract): string {
  return JSON.stringify(timeline.scenes.map(({ durationFrames: _ignored, ...rest }) => rest));
}

function songSignature(tribute: FamilyFilmInput): string {
  return JSON.stringify(familyFilmSongs(tribute, tribute.musicDirectorPlan));
}

/**
 * After a change to a film that follows the family's songs: when photos or clips were
 * added, removed, reordered or swapped, or the songs changed, cut the film to the
 * music again. Returns the new timeline, or null when nothing needs to change.
 *
 * Changes that only touch lengths are left alone, so a re-sync never loops.
 */
export function resyncAfterPhotoChange<T extends FamilyFilmInput & { timeline: TimelineContract | null }>(
  before: T | null,
  after: T,
  now: string,
): TimelineContract | null {
  const timeline = after.timeline;
  if (!timeline || !followsFamilySongs(timeline)) return null;
  if (before?.timeline) {
    const scenesChanged = sceneSignature(before.timeline) !== sceneSignature(timeline);
    const songsChanged = songSignature(before) !== songSignature(after);
    if (!scenesChanged && !songsChanged) return null;
  }
  let synced: ReturnType<typeof syncFilmToFamilySongs>;
  try {
    synced = syncFilmToFamilySongs(after, timeline, after.musicDirectorPlan, now);
  } catch {
    return null;
  }
  if (!synced) return null;
  const lengths = (t: TimelineContract) => JSON.stringify(t.scenes.map((scene) => scene.durationFrames));
  const musicClips = (t: TimelineContract) =>
    JSON.stringify(ensureAudioMix(t).tracks.filter((track) => track.kind === 'music').map((track) => track.clips));
  if (lengths(synced.timeline) === lengths(timeline) && musicClips(synced.timeline) === musicClips(timeline)) return null;
  return synced.timeline;
}
