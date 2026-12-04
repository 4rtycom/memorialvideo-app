import { z } from 'zod';

/**
 * Family-facing ceremony song moments, in service order:
 * entrance, song 1 to 4, exit (owner decision 2026-12-04).
 * Ids keep their earlier names where they existed so stored plans stay valid:
 * `opening` = entrance, `memories` = song 1, `farewell` = exit.
 */
export const MUSIC_DIRECTOR_SLOTS = ['opening', 'memories', 'song2', 'song3', 'song4', 'farewell'] as const;
export type MusicDirectorSlotId = (typeof MUSIC_DIRECTOR_SLOTS)[number];

/** Default (English) labels stored on new slots; the UI shows a translated label. */
export const MUSIC_DIRECTOR_SLOT_LABELS: Record<MusicDirectorSlotId, string> = {
  opening: 'Entrance',
  memories: 'Song 1',
  song2: 'Song 2',
  song3: 'Song 3',
  song4: 'Song 4',
  farewell: 'Exit',
};

/** The four songs during the service itself (between entrance and exit). */
export const MUSIC_DIRECTOR_SERVICE_SONG_SLOTS = ['memories', 'song2', 'song3', 'song4'] as const;

/**
 * Honest audio source state — never claim embedded playback when only a reference exists.
 * - empty: slot unused
 * - song_identified: title/artist/link known; no playable audio in the product
 * - audio_available: development catalog (or cleared personal) audio can preview
 * - venue_playback: family expects the venue to play this song live
 * - embedded_audio_licensed: licensed masters cleared for film embed (XB-002 gated)
 */
export const MUSIC_SOURCE_STATES = [
  'empty',
  'song_identified',
  'audio_available',
  'venue_playback',
  'embedded_audio_licensed',
  /** The family uploaded the song file itself; it plays in the film. */
  'family_upload',
] as const;
export type MusicSourceState = (typeof MUSIC_SOURCE_STATES)[number];

export const MUSIC_LINK_PLATFORMS = ['spotify', 'apple_music', 'youtube', 'other'] as const;
export type MusicLinkPlatform = (typeof MUSIC_LINK_PLATFORMS)[number];

/** Tempo and bar starts measured from an uploaded song (see domain beat-tracking). */
export const songBeatGridSchema = z.object({
  version: z.literal(1),
  bpm: z.number().min(40).max(200),
  barsMs: z.array(z.number().int().nonnegative().max(60 * 60_000)).min(1).max(1400),
  confidence: z.number().min(0).max(1),
});
export type SongBeatGrid = z.infer<typeof songBeatGridSchema>;

export const musicSongReferenceSchema = z.object({
  title: z.string().trim().max(160).default(''),
  artist: z.string().trim().max(160).default(''),
  /** External stream link kept as a reference only — never auto-fetched as audio. */
  linkUrl: z.string().trim().max(500).nullable().default(null),
  linkPlatform: z.enum(MUSIC_LINK_PLATFORMS).nullable().default(null),
  /** Synthetic/dev catalog id when chosen from the in-app catalog. */
  catalogTrackKey: z.string().min(1).max(80).nullable().default(null),
  /**
   * Known or family-entered song length in ms.
   * Used for pack projection — never invent a silent trim from a missing value.
   */
  durationMs: z.number().int().positive().max(60 * 60 * 1000).nullable().default(null),
  notes: z.string().trim().max(280).default(''),
  /** Album name from the song search, shown to the family and the funeral company. */
  albumTitle: z.string().trim().max(200).nullable().default(null),
  /** Song file the family uploaded (private memory asset); plays in the film. */
  audioAssetId: z
    .string()
    .regex(/^mem_[a-zA-Z0-9]{8,40}$/)
    .nullable()
    .default(null),
  /** Measured tempo and bars of the uploaded file, used to cut photos on the beat. */
  beatGrid: songBeatGridSchema.nullable().default(null),
  /** Cover art (https only) from the song search. Display only. */
  artworkUrl: z
    .string()
    .trim()
    .max(500)
    .regex(/^https:\/\//)
    .nullable()
    .default(null),
});
export type MusicSongReference = z.infer<typeof musicSongReferenceSchema>;

export const musicDirectorSlotSchema = z.object({
  id: z.enum(MUSIC_DIRECTOR_SLOTS),
  label: z.string().min(1).max(40),
  order: z.number().int().min(0).max(20),
  sourceState: z.enum(MUSIC_SOURCE_STATES).default('empty'),
  song: musicSongReferenceSchema.default({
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
  }),
});
export type MusicDirectorSlot = z.infer<typeof musicDirectorSlotSchema>;

/** Speech / silence cue between film moments — operator resumes in ceremony mode. */
export const ceremonySpeechPauseSchema = z.object({
  id: z.string().min(4).max(80),
  /** After which music slot the pause waits (null = before opening). */
  afterSlot: z.enum(MUSIC_DIRECTOR_SLOTS).nullable().default(null),
  label: z.string().trim().min(1).max(120),
  /** Soft still / waiting note for the operator cue sheet. */
  waitingNote: z.string().trim().max(280).default(''),
  enabled: z.boolean().default(true),
});
export type CeremonySpeechPause = z.infer<typeof ceremonySpeechPauseSchema>;

function emptyMusicDirectorSlot(id: MusicDirectorSlotId): z.input<typeof musicDirectorSlotSchema> {
  return { id, label: MUSIC_DIRECTOR_SLOT_LABELS[id], order: MUSIC_DIRECTOR_SLOTS.indexOf(id) };
}

/** Old three-moment labels, replaced by the new names on read. */
const LEGACY_SLOT_LABELS: Record<string, string> = {
  Opening: 'Entrance',
  Memories: 'Song 1',
  Farewell: 'Exit',
};

export const musicDirectorPlanSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    slots: z.array(musicDirectorSlotSchema).min(1).max(8),
    speechPauses: z.array(ceremonySpeechPauseSchema).max(12).default([]),
    rightsConfirmed: z.boolean().default(false),
    updatedAt: z.string().min(10).max(40).nullable().default(null),
  })
  .transform((plan) => {
    // Plans saved with the earlier three moments gain the new empty slots, in service order.
    const byId = new Map(plan.slots.map((slot) => [slot.id, slot]));
    const slots = MUSIC_DIRECTOR_SLOTS.map((id, order) => {
      const existing = byId.get(id);
      if (!existing) {
        return musicDirectorSlotSchema.parse(emptyMusicDirectorSlot(id));
      }
      return { ...existing, order, label: LEGACY_SLOT_LABELS[existing.label] ?? existing.label };
    });
    return { ...plan, slots };
  });
export type MusicDirectorPlan = z.infer<typeof musicDirectorPlanSchema>;

export function parseMusicDirectorPlan(input: unknown): MusicDirectorPlan {
  return musicDirectorPlanSchema.parse(input);
}
