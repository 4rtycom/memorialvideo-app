import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ASSET_STATUS } from '@memorialvideo/contracts';
import {
  canFulfillLocalFakeCheckout,
  createProjectPublicId,
  hashTimeline,
  isProjectPublicId,
  mapAssetStatusToUi,
  MEMORIAL_PACK_PACKAGE_KEY,
  memorialPackPolicy,
  nextCollectionStatus,
  nextOrderStatus,
  planAutosaveWrite,
  planTimelinePublish,
  shouldRevokeEntitlement,
  type AssetStatus,
  type AssetUiFailureCode,
  type CollectionStatus,
  type CommerceEventType,
  type InviteScope,
  type ShareScope,
} from '@memorialvideo/domain';
import {
  RENDER_JOB_STATUSES,
  THEME_KEYS,
  ceremonyMusicPlanSchema,
  musicDirectorPlanSchema,
  parseTimelineContract,
  peopleConsentSchema,
  sanitizePersonLabel,
  type AudioMixContract,
  type CeremonyMusicPlan,
  type MusicDirectorPlan,
  type PeopleConsent,
  type TimelineContract,
} from '@memorialvideo/contracts';
import {
  LEGACY_CONSUMER_PACK_IDS,
  peopleProcessingAllowed,
  resolveCreatorThemeKey,
  SINGLE_CONSUMER_PLAN_ID,
  type ProposedPlanId,
} from '@memorialvideo/domain';
import { z } from 'zod';
import { tributeLock, withStoreLock } from './store-lock';
import { automaticChapterTitle } from '@/lib/story-chapters';
import { followsFamilySongs, resyncAfterPhotoChange } from './family-film-sync';
import { META_KEY, shardBackend, tributeKey } from './store-shards';
import { creatorEnv } from './env';
import { isIngestTerminal, isVideoMemory, nextIngestStatus } from './ingest';
import { mediaFilePath } from './media-storage';
import { normalizeStillWithFfmpeg, normalizedStillAbsolutePath } from './normalize-still';
import {
  PersistenceUnavailableError,
  assertPersistenceWritable,
  readKvStoreDocument,
  resolvePersistence,
} from './persistence';
import { actorAllowsTribute, currentAccountId } from './actor';
import { applyFilmChoicesToTimeline, buildTimelineFromTribute, withMemoryInFilm } from './timeline';
import { lifeSpanLabel as lifeSpanFromLabels } from './tribute-helpers';

const assetStatusSchema = z.enum(ASSET_STATUS);

/** Hard cap per tribute; guests may fill only up to the guest cap so the family always keeps room. */
export const MAX_MEMORIES_PER_TRIBUTE = 200;
/** Song files for the Music Director (six moments, plus replaced versions). */
export const MAX_SONG_UPLOADS_PER_TRIBUTE = 24;

/** Song files live beside the memories but are not memories. */
export function isSongUpload(memory: { purpose?: 'memory' | 'song' }): boolean {
  return memory.purpose === 'song';
}

/** Stored product id: legacy pack ids map onto the single €49 product. */
const consumerPackIdSchema = z
  .enum(LEGACY_CONSUMER_PACK_IDS)
  .nullable()
  .default(null)
  .transform((value): ProposedPlanId | null => (value === null ? null : SINGLE_CONSUMER_PLAN_ID));
export const MAX_GUEST_FILLED_MEMORIES = 170;

export const memoryAssetSchema = z.object({
  id: z.string().min(8).max(80),
  title: z.string().trim().min(1).max(160),
  year: z.string().max(16).default(''),
  ingestStatus: assetStatusSchema,
  failureCode: z.enum(['heic', 'rejected', 'failed', 'generic']).nullable().optional(),
  imagePath: z.string().max(240),
  /** SHA-256 of stored original bytes. Absent until a private upload finishes. */
  checksumSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  /** Personal song uploads require an explicit rights confirmation. */
  rightsConfirmed: z.boolean().optional(),
  /** `song`: a music file for the Music Director, not shown among the memories. */
  purpose: z.enum(['memory', 'song']).optional(),
  /** Declared upload MIME — used to place short videos as TimelineContract video scenes. */
  contentType: z.string().max(120).optional(),
  /** Byte size declared at authorize time; the hosted upload is verified against it. */
  declaredByteSize: z.number().int().positive().max(40 * 1024 * 1024).optional(),
  /** Probed duration for video/mp4 (ms). Never invents length when absent. */
  durationMs: z.number().int().nonnegative().max(120_000).optional(),
  originalFilenameHint: z.string().max(80).optional(),
  source: z.enum(['owner', 'contributor']).default('owner'),
  /** First name only for owner review UI — never logged. */
  contributorName: z.string().max(40).optional(),
  contributorNote: z.string().max(280).optional(),
  reviewState: z.enum(['pending', 'accepted', 'declined']).default('accepted'),
  inviteId: z.string().max(80).optional(),
  createdAt: z.string().min(10).max(40),
  updatedAt: z.string().min(10).max(40),
});

export type MemoryAsset = z.infer<typeof memoryAssetSchema>;

export const contributorInviteSchema = z.object({
  id: z.string().min(8).max(80),
  /** SHA-256(pepper:token) hex — never store plaintext tokens. */
  tokenHash: z.string().regex(/^[a-f0-9]{64}$/),
  scope: z.enum(['upload_only', 'upload_and_comment']),
  expiresAt: z.string().min(10).max(40),
  useCount: z.number().int().min(0).default(0),
  maxUses: z.number().int().positive().nullable().default(200),
  revokedAt: z.string().min(10).max(40).nullable().default(null),
  createdAt: z.string().min(10).max(40),
});

/** Lists with a hard cap: make room by dropping revoked or expired entries (oldest last) before adding. */
function makeRoom<T>(list: T[], max: number, isDead: (item: T) => boolean): T[] | null {
  if (list.length < max) return list;
  const live = list.filter((item) => !isDead(item));
  return live.length < max ? live : null;
}

const isPast = (iso: string) => Date.parse(iso) <= Date.now();

export type StoredContributorInvite = z.infer<typeof contributorInviteSchema>;

export const privateShareSchema = z.object({
  id: z.string().min(8).max(80),
  tokenHash: z.string().regex(/^[a-f0-9]{64}$/),
  scope: z.enum(['preview', 'final_view', 'approval']),
  expiresAt: z.string().min(10).max(40),
  revokedAt: z.string().min(10).max(40).nullable().default(null),
  createdAt: z.string().min(10).max(40),
});

export type StoredPrivateShare = z.infer<typeof privateShareSchema>;

/** Local MV-110/119 placement proposal — never mutates timeline until family confirm. */
export const storedPlacementSuggestionSchema = z.object({
  id: z.string().min(8).max(80),
  assetId: z.string().min(8).max(80),
  suggestedChapterId: z.string().max(80).optional(),
  suggestedSortHint: z.number().int().optional(),
  status: z.enum(['proposed', 'confirmed', 'dismissed']),
  familyMustConfirm: z.literal(true).default(true),
  changeTimeline: z.literal(false).default(false),
  provenance: z
    .object({
      provider: z.string().max(80),
      model: z.string().max(80),
      version: z.string().max(40),
    })
    .default({
      provider: 'memorialvideo-collaboration-summary',
      model: 'placement-hint-v1',
      version: 'v1-local',
    }),
  /** Compiled insert_scene patch + snapshots after Preview. */
  filmPatch: z
    .object({
      patch: z.unknown(),
      beforeSnapshot: z.unknown(),
      afterSnapshot: z.unknown(),
      applyStatus: z.enum(['none', 'applied', 'reverted']),
    })
    .nullable()
    .default(null),
  createdAt: z.string().min(10).max(40),
  updatedAt: z.string().min(10).max(40),
});

export type StoredPlacementSuggestion = z.infer<typeof storedPlacementSuggestionSchema>;

export const storedCollaborationDecisionSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(8).max(80),
  kind: z.enum(['fact', 'placement', 'approval', 'exclusion', 'comment']),
  outcome: z.enum([
    'approve',
    'request_changes',
    'defer',
    'confirm',
    'dismiss',
    'keep_both',
    'leave_unresolved',
  ]),
  subjectType: z.enum([
    'review_comment',
    'story_conflict',
    'duplicate_pair',
    'placement_suggestion',
    'final_film',
    'review_task',
  ]),
  subjectId: z.string().min(1).max(120),
  status: z.enum(['active', 'superseded']).default('active'),
  decidedByFamily: z.literal(true),
  summary: z.string().max(400),
  summaryKey: z.string().max(120).optional(),
  relatedCommentId: z.string().max(80).optional(),
  relatedConflictId: z.string().max(80).optional(),
  relatedTaskId: z.string().max(80).optional(),
  version: z.number().int().nonnegative().default(0),
  createdAt: z.string().min(10).max(40),
});

export type StoredCollaborationDecision = z.infer<typeof storedCollaborationDecisionSchema>;

export const storedCollaborationTaskSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(8).max(80),
  kind: z.enum([
    'resolve_comment',
    'review_conflict',
    'review_duplicate',
    'confirm_placement',
    'final_approval',
  ]),
  status: z.enum(['open', 'done', 'cancelled']),
  subjectType: z.enum([
    'review_comment',
    'story_conflict',
    'duplicate_pair',
    'placement_suggestion',
    'final_film',
    'review_task',
  ]),
  subjectId: z.string().min(1).max(120),
  labelKey: z.string().max(120),
  version: z.number().int().nonnegative().default(0),
  createdAt: z.string().min(10).max(40),
  completedAt: z.string().min(10).max(40).nullable().default(null),
});

export type StoredCollaborationTask = z.infer<typeof storedCollaborationTaskSchema>;

export const guestSessionSchema = z.object({
  sessionId: z.string().min(16).max(80),
  inviteId: z.string().min(8).max(80),
  tributePublicId: z.string().regex(/^mv_[a-f0-9]{16}$/i),
  expiresAt: z.string().min(10).max(40),
  createdAt: z.string().min(10).max(40),
});

export type GuestSession = z.infer<typeof guestSessionSchema>;

export const renderJobSchema = z.object({
  id: z.string().min(8).max(80),
  kind: z.enum(['preview', 'final']),
  status: z.enum(RENDER_JOB_STATUSES),
  snapshotHash: z.string().min(16).max(80),
  timelineVersion: z.number().int().nonnegative(),
  attemptCount: z.number().int().nonnegative().default(0),
  queuedAt: z.string().min(10).max(40),
  updatedAt: z.string().min(10).max(40),
  lastHeartbeatAt: z.string().min(10).max(40).nullable().default(null),
  qcFailures: z.array(z.string()).default([]),
  /** Relative opaque path under .data — never a public URL. */
  outputPath: z.string().max(240).nullable().default(null),
  /** JPEG still beside READY MP4 (`ffmpeg -ss … -frames:v 1`). Failure never blocks READY. */
  posterPath: z.string().max(240).nullable().default(null),
  outputVerified: z.boolean().default(false),
  failureReason: z.string().max(80).nullable().default(null),
});

export type StoredRenderJob = z.infer<typeof renderJobSchema>;

export const memberSchema = z.object({
  id: z.string().min(8).max(80),
  /** Display label only — never an email in logs. */
  label: z.string().trim().min(1).max(80),
  role: z.enum(['owner', 'editor', 'viewer']),
  status: z.enum(['active', 'invited', 'revoked']),
  createdAt: z.string().min(10).max(40),
  updatedAt: z.string().min(10).max(40),
});

export type StoredMember = z.infer<typeof memberSchema>;

export const activityEventSchema = z.object({
  id: z.string().min(8).max(80),
  code: z.enum([
    'tribute_created',
    'memory_added',
    'invite_created',
    'invite_revoked',
    'collection_locked',
    'collection_opened',
    'timeline_edited',
    'render_enqueued',
    'render_failed',
    'render_ready',
    'share_created',
    'member_added',
    'checklist_updated',
    'pack_fulfilled',
    'ceremony_music_applied',
    'guided_audio_applied',
    'people_consent_updated',
    'placement_proposed',
    'placement_confirmed',
    'collaboration_decision',
    'enhancement_film_bound',
    'enhancement_film_reverted',
    'memory_removed',
    'enhancement_rejected',
  ]),
  /** Opaque correlation — no emails, tokens, filenames, captions. */
  correlationId: z.string().max(40).optional(),
  createdAt: z.string().min(10).max(40),
});

export type ActivityEvent = z.infer<typeof activityEventSchema>;

export const ceremonyChecklistSchema = z.object({
  downloadDevice: z.boolean().default(false),
  testVenue: z.boolean().default(false),
  soundtrackCleared: z.boolean().default(false),
  updatedAt: z.string().min(10).max(40).nullable().default(null),
});

export type CeremonyChecklist = z.infer<typeof ceremonyChecklistSchema>;

export const tributeSchema = z.object({
  publicId: z.string().regex(/^mv_[a-f0-9]{16}$/i),
  displayName: z.string().trim().min(1).max(160),
  bornLabel: z.string().max(80).default(''),
  rememberedLabel: z.string().max(80).default(''),
  about: z.string().max(500).default(''),
  ownerInitial: z.string().max(2).default('Y'),
  themeKey: z.enum(THEME_KEYS).default('timeless'),
  locale: z.enum(['en', 'nl', 'de', 'fr', 'es', 'pt', 'it', 'pl']).default('en'),
  firstFilmStage: z
    .enum(['idle', 'preparing_memories', 'building_story', 'arranging_film', 'finishing', 'ready_to_review', 'blocked'])
    .default('idle'),
  collectionStatus: z.enum(['NOT_STARTED', 'OPEN', 'LOCKED']).default('NOT_STARTED'),
  memories: z
    .array(memoryAssetSchema)
    .max(MAX_MEMORIES_PER_TRIBUTE + MAX_SONG_UPLOADS_PER_TRIBUTE)
    .default([]),
  invites: z.array(contributorInviteSchema).max(50).default([]),
  shares: z.array(privateShareSchema).max(50).default([]),
  renderJobs: z.array(renderJobSchema).max(40).default([]),
  members: z.array(memberSchema).max(40).default([]),
  activity: z.array(activityEventSchema).max(200).default([]),
  /** MV-110/119 local collab inbox — placement proposals + family decisions. */
  placementSuggestions: z.array(storedPlacementSuggestionSchema).max(100).default([]),
  collaborationDecisions: z.array(storedCollaborationDecisionSchema).max(200).default([]),
  collaborationTasks: z.array(storedCollaborationTaskSchema).max(100).default([]),
  ceremonyChecklist: ceremonyChecklistSchema.default({
    downloadDevice: false,
    testVenue: false,
    soundtrackCleared: false,
    updatedAt: null,
  }),
  /** Synthetic catalog track id only — user commercial uploads stay off. */
  soundtrackTrackId: z.string().max(80).nullable().default(null),
  musicRightsConfirmed: z.boolean().default(false),
  /** Ceremony music plan (single or 4-moment). Null until applied/saved. */
  ceremonyMusicPlan: ceremonyMusicPlanSchema.nullable().default(null),
  /** Family Music Director plan (Opening / Memories / Farewell + speech pauses). */
  musicDirectorPlan: musicDirectorPlanSchema.nullable().default(null),
  /** Pending Guided Audio mix (propose → preview → apply). */
  guidedAudioPending: z.unknown().nullable().default(null),
  /** People Intelligence consent — disabled by default; face detection not COMPLETE here. */
  peopleConsent: peopleConsentSchema.nullable().default(null),
  /** Family-labeled person profiles (manual). No biometric embeddings in creator local store. */
  peopleProfiles: z
    .array(
      z.object({
        id: z.string().min(8).max(80),
        displayLabel: z.string().trim().min(1).max(80),
        approvedForStory: z.boolean().default(false),
        approvedForFilm: z.boolean().default(false),
        createdAt: z.string().min(10).max(40),
        updatedAt: z.string().min(10).max(40),
      }),
    )
    .max(40)
    .default([]),
  /** Signed-in account that owns this tribute. Null only for unsigned local drafts. */
  ownerAccountId: z
    .string()
    .regex(/^acc_[a-f0-9]{16}$/)
    .nullable()
    .default(null),
  openingTitle: z.string().max(180).default(''),
  enhancementConsentLocal: z.boolean().default(false),
  enhancementRequests: z
    .array(
      z.object({
        id: z.string().min(8).max(80),
        memoryId: z.string().min(8).max(80),
        status: z.enum(['queued', 'processing', 'ready_local', 'unavailable', 'rejected']),
        note: z.string().max(200).default(''),
        variantPath: z.string().max(240).nullable().default(null),
        /** Family approved this local pixel-ops variant for film TimelineContract bind. */
        approvedForFilm: z.boolean().default(false),
        createdAt: z.string().min(10).max(40),
        updatedAt: z.string().min(10).max(40),
      }),
    )
    .max(100)
    .default([]),
  storyChapters: z
    .array(
      z.object({
        id: z.string().min(2).max(40),
        title: z.string().trim().min(1).max(120),
        yearHint: z.string().max(16).default(''),
        memoryIds: z.array(z.string()).max(80).default([]),
      }),
    )
    .max(40)
    .default([]),
  timeline: z.unknown().nullable().default(null),
  /** Optimistic concurrency for Guided/Studio autosave. */
  timelineVersion: z.number().int().nonnegative().default(0),
  /** Previous TimelineContract for one-step undo. */
  timelinePrevious: z.unknown().nullable().default(null),
  finalRendersUsed: z.number().int().nonnegative().default(0),
  /**
   * Selected product. There is one (€49); ids from the earlier three-pack line-up
   * are read and mapped onto it. Not a PackageKey entitlement.
   */
  selectedConsumerPackId: consumerPackIdSchema,
  entitlement: z
    .object({
      packageKey: z.literal(MEMORIAL_PACK_PACKAGE_KEY),
      grantedAt: z.string().min(10).max(40),
      source: z.enum(['local_fake', 'stripe']),
      /** Stripe order idempotency key when source is stripe. */
      orderId: z.string().min(8).max(80).optional(),
    })
    .nullable()
    .default(null),
  isFixtureSeed: z.boolean().default(false),
  createdAt: z.string().min(10).max(40),
  updatedAt: z.string().min(10).max(40),
});

export type Tribute = z.infer<typeof tributeSchema> & {
  timeline: TimelineContract | null;
  timelinePrevious: TimelineContract | null;
  guidedAudioPending: AudioMixContract | null;
};

export type CreatorPersonProfile = Tribute['peopleProfiles'][number];

/** Creator-local Stripe Checkout order (PENDING until webhook). */
export const checkoutOrderSchema = z.object({
  orderId: z.string().min(8).max(80),
  projectPublicId: z.string().regex(/^mv_[a-f0-9]{16}$/i),
  packageKey: z.literal(MEMORIAL_PACK_PACKAGE_KEY),
  consumerPackId: consumerPackIdSchema,
  status: z.enum(['PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED', 'DISPUTED', 'PARTIALLY_REFUNDED']),
  providerCheckoutId: z.string().max(120).nullable().default(null),
  createdAt: z.string().min(10).max(40),
  paidAt: z.string().min(10).max(40).nullable().default(null),
});

export type CheckoutOrder = z.infer<typeof checkoutOrderSchema>;

export const paymentEventSchema = z.object({
  providerEventId: z.string().min(8).max(120),
  eventType: z.string().min(4).max(80),
  orderId: z.string().min(8).max(80),
  processedAt: z.string().min(10).max(40),
});

export type StoredPaymentEvent = z.infer<typeof paymentEventSchema>;

export const accountSchema = z.object({
  id: z.string().regex(/^acc_[a-f0-9]{16}$/),
  emailHash: z.string().regex(/^[a-f0-9]{64}$/),
  passwordHash: z.string().min(20).max(300),
  createdAt: z.string().min(10).max(40),
  /** SHA-256 of the one-time password-reset token (the token itself is only ever emailed). */
  resetTokenHash: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(),
  resetExpiresAt: z.string().min(10).max(40).nullable().optional(),
});

export type CreatorAccount = z.infer<typeof accountSchema>;

const storeSchema = z.object({
  version: z.literal(5),
  tributes: z.record(z.string(), tributeSchema),
  guestSessions: z.record(z.string(), guestSessionSchema).default({}),
  orders: z.record(z.string(), checkoutOrderSchema).default({}),
  paymentEvents: z.record(z.string(), paymentEventSchema).default({}),
  accounts: z.record(z.string(), accountSchema).default({}),
});

export type CreatorStore = z.infer<typeof storeSchema>;

const ACTIVE_COOKIE = 'mv_creator_tribute';
const GUEST_COOKIE = 'mv_creator_guest';

export function activeTributeCookieName(): string {
  return ACTIVE_COOKIE;
}

export function guestSessionCookieName(): string {
  return GUEST_COOKIE;
}

export async function loadCreatorStore(scope: StoreScope = {}): Promise<CreatorStore> {
  return readStore(scope);
}

export async function saveCreatorStore(store: CreatorStore): Promise<void> {
  await writeStore(store);
}

function storeDir(): string {
  return path.join(process.cwd(), '.data');
}

function storePath(): string {
  return path.join(storeDir(), 'creator-store.json');
}


function migrateMemory(raw: Record<string, unknown>): MemoryAsset {
  if (typeof raw.ingestStatus === 'string') {
    return memoryAssetSchema.parse({
      source: 'owner',
      reviewState: 'accepted',
      ...raw,
    });
  }
  // v1: status was UI-facing
  const ui = typeof raw.status === 'string' ? raw.status : 'ready';
  const ingestStatus: AssetStatus =
    ui === 'uploading'
      ? 'UPLOADING'
      : ui === 'processing'
        ? 'PROCESSING'
        : ui === 'needs_attention'
          ? 'REJECTED'
          : 'READY';
  const now = typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString();
  return memoryAssetSchema.parse({
    id: raw.id,
    title: raw.title,
    year: raw.year ?? '',
    ingestStatus,
    failureCode: null,
    imagePath: raw.imagePath,
    source: 'owner',
    reviewState: 'accepted',
    createdAt: now,
    updatedAt: now,
  });
}

function migrateTribute(raw: Record<string, unknown>): Tribute {
  const memoriesRaw = Array.isArray(raw.memories) ? raw.memories : [];
  const memories = memoriesRaw.map((m) => migrateMemory(m as Record<string, unknown>));
  const invitesRaw = Array.isArray(raw.invites) ? raw.invites : [];
  const sharesRaw = Array.isArray(raw.shares) ? raw.shares : [];
  const renderJobsRaw = Array.isArray(raw.renderJobs) ? raw.renderJobs : [];
  const membersRaw = Array.isArray(raw.members) ? raw.members : [];
  const activityRaw = Array.isArray(raw.activity) ? raw.activity : [];
  const ownerLabel =
    typeof raw.displayName === 'string' && raw.displayName.trim()
      ? 'Owner'
      : 'Owner';
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString();
  const defaultMembers =
    membersRaw.length > 0
      ? membersRaw
      : [
          {
            id: `mbr_owner_${String(raw.publicId ?? 'x').slice(-8)}`,
            label: ownerLabel,
            role: 'owner',
            status: 'active',
            createdAt,
            updatedAt: createdAt,
          },
        ];
  const parsed = tributeSchema.parse({
    ...raw,
    themeKey: resolveCreatorThemeKey(
      typeof raw.themeKey === 'string' ? raw.themeKey : 'timeless',
    ),
    collectionStatus: raw.collectionStatus ?? 'NOT_STARTED',
    memories,
    invites: invitesRaw,
    shares: sharesRaw,
    renderJobs: renderJobsRaw,
    members: defaultMembers,
    activity: activityRaw,
    placementSuggestions: Array.isArray(raw.placementSuggestions) ? raw.placementSuggestions : [],
    collaborationDecisions: Array.isArray(raw.collaborationDecisions)
      ? raw.collaborationDecisions
      : [],
    collaborationTasks: Array.isArray(raw.collaborationTasks) ? raw.collaborationTasks : [],
    ceremonyChecklist: raw.ceremonyChecklist ?? {
      downloadDevice: false,
      testVenue: false,
      soundtrackCleared: false,
      updatedAt: null,
    },
    timeline: raw.timeline ?? null,
    timelinePrevious: raw.timelinePrevious ?? null,
    timelineVersion: typeof raw.timelineVersion === 'number' ? raw.timelineVersion : raw.timeline ? 1 : 0,
    finalRendersUsed: typeof raw.finalRendersUsed === 'number' ? raw.finalRendersUsed : 0,
  });
  // A paid tribute never carries the preview watermark into its film (local or Stripe fulfilment,
  // including films arranged before the purchase). Previews stay watermarked by render kind.
  const storedTimeline = (parsed.timeline as TimelineContract | null) ?? null;
  const timeline =
    storedTimeline && parsed.entitlement && storedTimeline.watermark
      ? { ...storedTimeline, watermark: false }
      : storedTimeline;
  return {
    ...parsed,
    timeline,
    timelinePrevious: (parsed.timelinePrevious as TimelineContract | null) ?? null,
    guidedAudioPending: (parsed.guidedAudioPending as AudioMixContract | null) ?? null,
  };
}

function parseStoreDocument(rawText: string): CreatorStore {
  const raw = JSON.parse(rawText) as {
    version?: number;
    tributes?: Record<string, Record<string, unknown>>;
    guestSessions?: Record<string, unknown>;
    orders?: Record<string, unknown>;
    paymentEvents?: Record<string, unknown>;
    accounts?: Record<string, unknown>;
  };
  const tributes: Record<string, z.infer<typeof tributeSchema>> = {};
  for (const [id, tribute] of Object.entries(raw.tributes ?? {})) {
    tributes[id] = migrateTribute(tribute);
  }
  const guestSessions: Record<string, GuestSession> = {};
  for (const [id, session] of Object.entries(raw.guestSessions ?? {})) {
    const parsed = guestSessionSchema.safeParse(session);
    if (parsed.success) {
      guestSessions[id] = parsed.data;
    }
  }
  const orders: Record<string, CheckoutOrder> = {};
  for (const [id, order] of Object.entries(raw.orders ?? {})) {
    const parsed = checkoutOrderSchema.safeParse(order);
    if (parsed.success) {
      orders[id] = parsed.data;
    }
  }
  const paymentEvents: Record<string, StoredPaymentEvent> = {};
  for (const [id, event] of Object.entries(raw.paymentEvents ?? {})) {
    const parsed = paymentEventSchema.safeParse(event);
    if (parsed.success) {
      paymentEvents[id] = parsed.data;
    }
  }
  const accounts: Record<string, CreatorAccount> = {};
  for (const [id, account] of Object.entries(raw.accounts ?? {})) {
    const parsed = accountSchema.safeParse(account);
    if (parsed.success) {
      accounts[id] = parsed.data;
    }
  }
  return storeSchema.parse({ version: 5, tributes, guestSessions, orders, paymentEvents, accounts });
}

/* ------------------------------------------------------------------
   Persistence (store v6): one meta record + one record per tribute.
   See store-shards.ts. The v5 single document is read once to migrate
   and then left untouched as a backup.
   ------------------------------------------------------------------ */

const tributeIndexEntrySchema = z.object({
  owner: z.string().nullable().default(null),
  invites: z.array(z.string()).default([]),
  shares: z.array(z.string()).default([]),
  updatedAt: z.string().default(''),
});
type TributeIndexEntry = z.infer<typeof tributeIndexEntrySchema>;

const metaSchema = z.object({
  version: z.literal(6),
  index: z.record(z.string(), tributeIndexEntrySchema).default({}),
  guestSessions: z.record(z.string(), z.unknown()).default({}),
  orders: z.record(z.string(), z.unknown()).default({}),
  paymentEvents: z.record(z.string(), z.unknown()).default({}),
  accounts: z.record(z.string(), z.unknown()).default({}),
});
type StoreMeta = z.infer<typeof metaSchema>;

type StoreSnapshot = {
  /** Canonical JSON of each tribute as read, to write only what changed. */
  tributes: Map<string, string>;
  meta: StoreMeta;
};

const snapshots = new WeakMap<CreatorStore, StoreSnapshot>();

function emptyMeta(): StoreMeta {
  return { version: 6, index: {}, guestSessions: {}, orders: {}, paymentEvents: {}, accounts: {} };
}

function indexEntryFor(tribute: Tribute | z.infer<typeof tributeSchema>): TributeIndexEntry {
  return {
    owner: tribute.ownerAccountId ?? null,
    invites: tribute.invites.map((invite) => invite.tokenHash),
    shares: tribute.shares.map((share) => share.tokenHash),
    updatedAt: tribute.updatedAt,
  };
}

function canonicalTribute(tribute: unknown): string {
  return JSON.stringify(tributeSchema.parse(tribute));
}

function parseRecords<T>(
  raw: Record<string, unknown>,
  schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false } },
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, value] of Object.entries(raw)) {
    const parsed = schema.safeParse(value);
    if (parsed.success) out[id] = parsed.data;
  }
  return out;
}

/** The v5 single document, wherever it lived. Only read for migration. */
async function readLegacyDocument(): Promise<string | null> {
  const persistence = await resolvePersistence();
  try {
    if (persistence.kind === 'database') {
      const { readSqlDocument } = await import('./sql-store');
      return await readSqlDocument();
    }
    if (persistence.kind === 'vercel_kv') {
      return await readKvStoreDocument();
    }
    return await readFile(storePath(), 'utf8');
  } catch (error) {
    if (error instanceof PersistenceUnavailableError) throw error;
    return null;
  }
}

let migration: Promise<void> | null = null;

/** Test hook: forget that this process already checked the migration. */
export function resetStoreMigrationForTests(): void {
  migration = null;
}

/**
 * First use after the v6 upgrade: copy every tribute of the v5 document into
 * its own record and build the meta record. Runs once per process, under the
 * store lock, and is safe to repeat (it only runs while no meta record exists).
 */
async function ensureMigrated(): Promise<void> {
  if (!migration) {
    migration = (async () => {
      const backend = await shardBackend();
      const existing = await backend.get([META_KEY]);
      if (existing.has(META_KEY)) return;
      await withStoreLock(async () => {
        const again = await backend.get([META_KEY]);
        if (again.has(META_KEY)) return;
        const legacyText = await readLegacyDocument();
        const meta = emptyMeta();
        if (legacyText) {
          const legacy = parseStoreDocument(legacyText);
          const entries: Array<[string, string]> = [];
          for (const [id, tribute] of Object.entries(legacy.tributes)) {
            entries.push([tributeKey(id), canonicalTribute(tribute)]);
            meta.index[id] = indexEntryFor(tribute);
          }
          await backend.put(entries);
          meta.guestSessions = legacy.guestSessions;
          meta.orders = legacy.orders;
          meta.paymentEvents = legacy.paymentEvents;
          meta.accounts = legacy.accounts;
        }
        await backend.put([[META_KEY, JSON.stringify(meta)]]);
      }, ['migration']);
    })().catch((error: unknown) => {
      migration = null;
      throw error;
    });
  }
  await migration;
}

async function readMeta(): Promise<StoreMeta> {
  const backend = await shardBackend();
  const records = await backend.get([META_KEY]);
  const text = records.get(META_KEY);
  if (!text) return emptyMeta();
  const parsed = metaSchema.safeParse(JSON.parse(text));
  return parsed.success ? parsed.data : emptyMeta();
}

export type StoreScope = {
  /**
   * Which tributes to load: a list of public ids (only those), or 'all'.
   * Default: the signed-in account's tributes, or all when nobody is signed in.
   */
  tributes?: readonly string[] | 'all';
};

async function loadStore(scope: StoreScope, scoped: boolean): Promise<CreatorStore> {
  let meta: StoreMeta;
  try {
    await ensureMigrated();
    meta = await readMeta();
  } catch (error) {
    if (error instanceof PersistenceUnavailableError) throw error;
    meta = emptyMeta();
  }
  const actor = scoped ? currentAccountId() : null;
  let ids: string[];
  if (Array.isArray(scope.tributes)) {
    ids = scope.tributes.filter((id) => id in meta.index);
  } else if (scope.tributes === 'all' || !actor) {
    ids = Object.keys(meta.index);
  } else {
    ids = Object.entries(meta.index)
      .filter(([, entry]) => entry.owner === actor)
      .map(([id]) => id);
  }

  const snapshot: StoreSnapshot = { tributes: new Map(), meta };
  const tributes: CreatorStore['tributes'] = {};
  if (ids.length > 0) {
    const backend = await shardBackend();
    const records = await backend.get(ids.map(tributeKey));
    for (const id of ids) {
      const text = records.get(tributeKey(id));
      if (!text) continue;
      let tribute: Tribute;
      try {
        tribute = migrateTribute(JSON.parse(text) as Record<string, unknown>);
      } catch {
        continue;
      }
      // Signed-in requests only ever see their own tributes.
      if (actor && tribute.ownerAccountId !== actor) continue;
      tributes[id] = tribute;
      snapshot.tributes.set(id, canonicalTribute(tribute));
    }
  }

  const store = storeSchema.parse({
    version: 5,
    tributes,
    guestSessions: parseRecords(meta.guestSessions, guestSessionSchema),
    orders: parseRecords(meta.orders, checkoutOrderSchema),
    paymentEvents: parseRecords(meta.paymentEvents, paymentEventSchema),
    accounts: parseRecords(meta.accounts, accountSchema),
  }) as CreatorStore;
  snapshots.set(store, snapshot);
  return store;
}

/** Everything, regardless of who is signed in (cron sweeps, asset index). */
async function readStoreUnscoped(scope: StoreScope = { tributes: 'all' }): Promise<CreatorStore> {
  return loadStore(scope, false);
}

/** What this request may see; pass `tributes` to load only those records. */
async function readStore(scope: StoreScope = {}): Promise<CreatorStore> {
  return loadStore(scope, true);
}

/** Apply this store's changes to a map in meta: added, changed and removed keys. */
function mergeMap(
  persisted: Record<string, unknown>,
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...persisted };
  const seen = new Set(Object.keys(after));
  for (const [key, value] of Object.entries(after)) {
    if (!before || JSON.stringify(before[key]) !== JSON.stringify(value)) out[key] = value;
  }
  if (before) {
    for (const key of Object.keys(before)) {
      if (!seen.has(key)) delete out[key];
    }
  }
  return out;
}

/**
 * A film that follows the family's songs is cut to the music again whenever its photos
 * or clips change (added, removed, reordered, swapped) or its songs change, so the
 * family never has to remember to do that. The change is applied to the tribute object
 * itself, so callers return the synced film.
 */
function keepFamilySongsFilmsInSync(store: CreatorStore, snapshot: StoreSnapshot | undefined): void {
  const now = new Date().toISOString();
  for (const [id, raw] of Object.entries(store.tributes)) {
    const tribute = migrateTribute(raw as unknown as Record<string, unknown>);
    if (!followsFamilySongs(tribute.timeline)) continue;
    const beforeJson = snapshot?.tributes.get(id);
    const before = beforeJson ? migrateTribute(JSON.parse(beforeJson) as Record<string, unknown>) : null;
    const synced = resyncAfterPhotoChange(before, tribute, now);
    if (synced) (raw as { timeline: unknown }).timeline = synced;
  }
}

/**
 * Write only what changed since this store was read: changed or new tribute
 * records, the meta record when its maps or the index changed, and removal of
 * tributes that were loaded and then deleted.
 */
async function writeStore(store: CreatorStore): Promise<void> {
  await assertPersistenceWritable();
  await ensureMigrated();
  const backend = await shardBackend();
  const snapshot = snapshots.get(store);
  keepFamilySongsFilmsInSync(store, snapshot);
  const checked = storeSchema.parse(store);

  const puts: Array<[string, string]> = [];
  const written: Array<[string, z.infer<typeof tributeSchema>]> = [];
  for (const [id, tribute] of Object.entries(checked.tributes)) {
    const json = canonicalTribute(tribute);
    if (snapshot?.tributes.get(id) !== json) {
      puts.push([tributeKey(id), json]);
      written.push([id, tribute]);
    }
  }
  const deleted = snapshot
    ? [...snapshot.tributes.keys()].filter((id) => !(id in checked.tributes))
    : [];

  if (puts.length > 0) await backend.put(puts);

  // Merge with the meta as it is now, under its own short lock: changes to other
  // memorials run in parallel and update the same meta record.
  const before = snapshot?.meta;
  const meta = await withStoreLock(async () => {
    const current = await readMeta();
    const next: StoreMeta = {
      version: 6,
      index: { ...current.index },
      guestSessions: mergeMap(current.guestSessions, before?.guestSessions, checked.guestSessions),
      orders: mergeMap(current.orders, before?.orders, checked.orders),
      paymentEvents: mergeMap(current.paymentEvents, before?.paymentEvents, checked.paymentEvents),
      accounts: mergeMap(current.accounts, before?.accounts, checked.accounts),
    };
    for (const [id, tribute] of written) next.index[id] = indexEntryFor(tribute);
    for (const id of deleted) delete next.index[id];
    const metaJson = JSON.stringify(next);
    if (metaJson !== JSON.stringify(current)) await backend.put([[META_KEY, metaJson]]);
    return next;
  }, ['meta']);

  if (deleted.length > 0) await backend.del(deleted.map(tributeKey));

  // The same store object may be written again: it now matches what is stored.
  snapshots.set(store, {
    tributes: new Map(Object.entries(checked.tributes).map(([id, t]) => [id, canonicalTribute(t)])),
    meta,
  });
}

/** Tribute ids by invite or share token hash, from the index (no tribute reads). */
async function tributeIdForToken(kind: 'invites' | 'shares', tokenHash: string): Promise<string | null> {
  await ensureMigrated();
  const meta = await readMeta();
  for (const [id, entry] of Object.entries(meta.index)) {
    if (entry[kind].includes(tokenHash)) return id;
  }
  return null;
}

export type CreateTributeInput = {
  displayName: string;
  bornLabel?: string;
  rememberedLabel?: string;
  about?: string;
  ownerInitial?: string;
  locale?: Tribute['locale'];
};

async function createTributeUnlocked(input: CreateTributeInput): Promise<Tribute> {
  const now = new Date().toISOString();
  const publicId = createProjectPublicId();
  if (!isProjectPublicId(publicId)) {
    throw new Error('invalid_public_id');
  }
  const tribute = migrateTribute(
    tributeSchema.parse({
      publicId,
      displayName: input.displayName.trim(),
      bornLabel: input.bornLabel?.trim() ?? '',
      rememberedLabel: input.rememberedLabel?.trim() ?? '',
      about: input.about?.trim() ?? '',
      ownerInitial: (input.ownerInitial?.trim() || 'Y').slice(0, 2).toUpperCase(),
      themeKey: 'timeless',
      firstFilmStage: 'idle',
      locale: input.locale ?? 'en',
      memories: [],
      invites: [],
      shares: [],
      renderJobs: [],
      members: [
        {
          id: `mbr_owner_${publicId.slice(-8)}`,
          label: 'Owner',
          role: 'owner',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        },
      ],
      activity: [
        {
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'tribute_created',
          createdAt: now,
        },
      ],
      ceremonyChecklist: {
        downloadDevice: false,
        testVenue: false,
        soundtrackCleared: false,
        updatedAt: null,
      },
      timeline: null,
      timelinePrevious: null,
      timelineVersion: 0,
      finalRendersUsed: 0,
      entitlement: null,
      ownerAccountId: currentAccountId(),
      isFixtureSeed: false,
      createdAt: now,
      updatedAt: now,
    }),
  );
  const store = await readStore({ tributes: [] });
  store.tributes[publicId] = tribute;
  await writeStore(store);
  return tribute;
}

export async function getTribute(publicId: string): Promise<Tribute | null> {
  if (!isProjectPublicId(publicId)) {
    return null;
  }
  const store = await readStore({ tributes: [publicId] });
  const tribute = store.tributes[publicId];
  if (!tribute) {
    return null;
  }
  const migrated = migrateTribute(tribute as unknown as Record<string, unknown>);
  if (!actorAllowsTribute(migrated.ownerAccountId)) {
    return null;
  }
  return migrated;
}

export async function listTributes(): Promise<Tribute[]> {
  const store = await readStore();
  return Object.values(store.tributes)
    .map((t) => migrateTribute(t as unknown as Record<string, unknown>))
    .filter((tribute) => actorAllowsTribute(tribute.ownerAccountId))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function updateTributeUnlocked(
  publicId: string,
  patch: Partial<
    Pick<
      Tribute,
      | 'displayName'
      | 'bornLabel'
      | 'rememberedLabel'
      | 'about'
      | 'themeKey'
      | 'locale'
      | 'firstFilmStage'
      | 'soundtrackTrackId'
      | 'musicRightsConfirmed'
      | 'ceremonyMusicPlan'
      | 'musicDirectorPlan'
      | 'openingTitle'
      | 'enhancementConsentLocal'
      | 'storyChapters'
      | 'selectedConsumerPackId'
    >
  >,
): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const resolvedPatch = {
    ...patch,
    ...(patch.themeKey !== undefined
      ? { themeKey: resolveCreatorThemeKey(patch.themeKey) }
      : {}),
  };
  const filmChoiceTouched =
    resolvedPatch.themeKey !== undefined ||
    resolvedPatch.openingTitle !== undefined ||
    resolvedPatch.soundtrackTrackId !== undefined ||
    resolvedPatch.musicRightsConfirmed !== undefined ||
    resolvedPatch.displayName !== undefined ||
    resolvedPatch.locale !== undefined;
  let timeline = existing.timeline as TimelineContract | null;
  let timelineVersion = existing.timelineVersion;
  let timelinePrevious = existing.timelinePrevious;
  if (filmChoiceTouched && timeline) {
    const merged = migrateTribute(
      tributeSchema.parse({
        ...existing,
        ...resolvedPatch,
      }) as unknown as Record<string, unknown>,
    );
    timelinePrevious = timeline;
    timeline = applyFilmChoicesToTimeline(timeline, {
      themeKey: merged.themeKey,
      openingTitle: merged.openingTitle,
      displayName: merged.displayName,
      soundtrackTrackId: merged.soundtrackTrackId,
      musicRightsConfirmed: merged.musicRightsConfirmed,
      locale: merged.locale,
      entitlement: merged.entitlement,
    });
    timelineVersion = existing.timelineVersion + 1;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      ...resolvedPatch,
      timeline,
      timelinePrevious,
      timelineVersion,
      updatedAt: new Date().toISOString(),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return next;
}

/**
 * Atomically persist a Ceremony Music plan onto the TimelineContract AudioMix.
 * Single version bump — avoids film-choice rewrite racing with saveTimeline.
 */
async function persistCeremonyMusicApplyUnlocked(input: {
  publicId: string;
  plan: CeremonyMusicPlan;
  timeline: TimelineContract;
  soundtrackTrackId: string | null;
  musicDirectorPlan?: MusicDirectorPlan | null;
}): Promise<
  | { ok: true; tribute: Tribute }
  | { ok: false; reason: 'not_found' }
> {
  const store = await readStore({ tributes: [input.publicId] });
  const existing = store.tributes[input.publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      ceremonyMusicPlan: input.plan,
      ...(input.musicDirectorPlan !== undefined
        ? { musicDirectorPlan: input.musicDirectorPlan }
        : {}),
      soundtrackTrackId: input.soundtrackTrackId,
      musicRightsConfirmed: true,
      timeline: input.timeline,
      timelinePrevious: current.timeline,
      timelineVersion: current.timelineVersion + 1,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'ceremony_music_applied',
          correlationId: hashTimeline(input.timeline).slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[input.publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

async function persistFamilySongsFilmUnlocked(input: {
  publicId: string;
  timeline: TimelineContract;
  musicDirectorPlan: MusicDirectorPlan;
}): Promise<{ ok: true; tribute: Tribute } | { ok: false; reason: 'not_found' }> {
  const store = await readStore({ tributes: [input.publicId] });
  const existing = store.tributes[input.publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      musicDirectorPlan: input.musicDirectorPlan,
      musicRightsConfirmed: true,
      timeline: input.timeline,
      timelinePrevious: current.timeline,
      timelineVersion: current.timelineVersion + 1,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'ceremony_music_applied',
          correlationId: hashTimeline(input.timeline).slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[input.publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

export function persistFamilySongsFilm(
  ...args: Parameters<typeof persistFamilySongsFilmUnlocked>
): ReturnType<typeof persistFamilySongsFilmUnlocked> {
  return withStoreLock(() => persistFamilySongsFilmUnlocked(...args), [tributeLock(args[0].publicId)]);
}

async function persistGuidedAudioPendingUnlocked(
  publicId: string,
  mix: AudioMixContract,
): Promise<{ ok: true; tribute: Tribute } | { ok: false; reason: 'not_found' }> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      guidedAudioPending: mix,
      updatedAt: new Date().toISOString(),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

async function persistGuidedAudioApplyUnlocked(input: {
  publicId: string;
  timeline: TimelineContract;
}): Promise<{ ok: true; tribute: Tribute } | { ok: false; reason: 'not_found' }> {
  const store = await readStore({ tributes: [input.publicId] });
  const existing = store.tributes[input.publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      timeline: input.timeline,
      timelinePrevious: current.timeline,
      timelineVersion: current.timelineVersion + 1,
      guidedAudioPending: null,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'guided_audio_applied',
          correlationId: hashTimeline(input.timeline).slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[input.publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

function defaultPeopleConsent(tributePublicId: string): PeopleConsent {
  return peopleConsentSchema.parse({
    schemaVersion: 1,
    tributePublicId,
    state: 'disabled',
    localApproved: false,
    externalApproved: false,
    policyVersion: 'people-intelligence-v1',
    retainFamilyLabelsOnDeletion: false,
    version: 0,
    changeTimeline: false,
  });
}

export function peopleConsentFor(tribute: Tribute): PeopleConsent {
  if (tribute.peopleConsent) {
    return peopleConsentSchema.parse(tribute.peopleConsent);
  }
  return defaultPeopleConsent(tribute.publicId);
}

export function peopleIntelOverview(tribute: Tribute) {
  const consent = peopleConsentFor(tribute);
  return {
    consent: {
      state: consent.state,
      localApproved: consent.localApproved,
      externalApproved: consent.externalApproved,
      version: consent.version,
    },
    processingAllowed: peopleProcessingAllowed(consent),
    detectionEngine: {
      available: false as const,
      status: 'not_wired_in_creator' as const,
      note: 'Face detection / embeddings are not COMPLETE in apps/creator. Manual family labels only. Production biometric legal review remains XB-010.',
    },
    profiles: tribute.peopleProfiles,
    clusters: [] as const,
    observations: [] as const,
    jobs: [] as const,
  };
}

async function updatePeopleConsentUnlocked(
  publicId: string,
  action: 'grant_local' | 'revoke' | 'delete_derived',
  expectedVersion?: number,
): Promise<
  | { ok: true; tribute: Tribute; overview: ReturnType<typeof peopleIntelOverview> }
  | { ok: false; reason: 'not_found' | 'conflict' }
> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const consent = peopleConsentFor(current);
  if (expectedVersion !== undefined && expectedVersion !== consent.version) {
    return { ok: false, reason: 'conflict' };
  }
  const now = new Date().toISOString();
  let nextConsent: PeopleConsent;
  let profiles = current.peopleProfiles;
  if (action === 'grant_local') {
    nextConsent = peopleConsentSchema.parse({
      ...consent,
      state: 'local_approved',
      localApproved: true,
      externalApproved: false,
      approvedAt: now,
      revokedAt: undefined,
      version: consent.version + 1,
    });
  } else if (action === 'revoke') {
    nextConsent = peopleConsentSchema.parse({
      ...consent,
      state: 'revoked',
      localApproved: false,
      externalApproved: false,
      revokedAt: now,
      version: consent.version + 1,
    });
  } else {
    nextConsent = peopleConsentSchema.parse({
      ...consent,
      state: 'disabled',
      localApproved: false,
      externalApproved: false,
      retainFamilyLabelsOnDeletion: true,
      version: consent.version + 1,
    });
    // Derived face data would be wiped here — creator has none. Keep family labels.
    profiles = current.peopleProfiles;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      peopleConsent: nextConsent,
      peopleProfiles: profiles,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'people_consent_updated',
          correlationId: action.slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next, overview: peopleIntelOverview(next) };
}

async function upsertPeopleProfileUnlocked(
  publicId: string,
  input: { displayLabel: string; approvedForStory?: boolean; approvedForFilm?: boolean },
): Promise<
  | { ok: true; tribute: Tribute; overview: ReturnType<typeof peopleIntelOverview> }
  | { ok: false; reason: 'not_found' | 'consent_required' | 'invalid_label' }
> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  if (!peopleProcessingAllowed(peopleConsentFor(current))) {
    return { ok: false, reason: 'consent_required' };
  }
  const label = sanitizePersonLabel(input.displayLabel);
  if (!label) {
    return { ok: false, reason: 'invalid_label' };
  }
  const now = new Date().toISOString();
  const profile = {
    id: `ppl_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    displayLabel: label,
    approvedForStory: Boolean(input.approvedForStory),
    approvedForFilm: Boolean(input.approvedForFilm),
    createdAt: now,
    updatedAt: now,
  };
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      peopleProfiles: [profile, ...current.peopleProfiles].slice(0, 40),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next, overview: peopleIntelOverview(next) };
}

export type AddMemoryInput = {
  id?: string;
  title: string;
  year?: string;
  imagePath?: string;
  filename?: string;
  contentType?: string;
  byteSize?: number;
  rightsConfirmed?: boolean;
  purpose?: 'memory' | 'song';
  durationMs?: number;
  /** When true, start as READY (fixture/local sample after job complete). Default starts UPLOADING. */
  alreadyReady?: boolean;
  /** Start as PENDING_UPLOAD awaiting TUS bytes. */
  awaitBytes?: boolean;
  source?: 'owner' | 'contributor';
  contributorName?: string;
  contributorNote?: string;
  inviteId?: string;
  reviewState?: 'pending' | 'accepted' | 'declined';
};

async function addMemoryUnlocked(publicId: string, input: AddMemoryInput): Promise<MemoryAsset | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const purpose = input.purpose ?? 'memory';
  const counted = existing.memories.filter((item) => item.purpose !== 'song');
  const songs = existing.memories.length - counted.length;
  if (purpose === 'memory' && counted.length >= MAX_MEMORIES_PER_TRIBUTE) {
    return null;
  }
  if (purpose === 'song' && songs >= MAX_SONG_UPLOADS_PER_TRIBUTE) {
    return null;
  }
  const now = new Date().toISOString();
  const filename = input.filename?.trim() ?? '';
  const source = input.source ?? 'owner';

  // HEIC is accepted: browser and/or server convert to JPEG before READY (MV-AUD-007).
  const ingestStatus: AssetStatus = input.alreadyReady
    ? 'READY'
    : input.awaitBytes
      ? 'PENDING_UPLOAD'
      : 'UPLOADING';
  const failureCode: AssetUiFailureCode | null = null;

  const memory = memoryAssetSchema.parse({
    id:
      input.id && /^mem_[a-f0-9]{16}$/.test(input.id)
        ? input.id
        : `mem_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    title: input.title.trim(),
    year: input.year?.trim() ?? '',
    ingestStatus,
    failureCode,
    imagePath: input.imagePath?.trim() || '/fixtures/memory-a.png',
    contentType: input.contentType?.trim().slice(0, 120) || undefined,
    declaredByteSize: input.byteSize && input.byteSize > 0 ? input.byteSize : undefined,
    rightsConfirmed: input.rightsConfirmed === true ? true : undefined,
    purpose: purpose === 'song' ? 'song' : undefined,
    durationMs:
      typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
        ? Math.max(0, Math.round(input.durationMs))
        : undefined,
    originalFilenameHint: filename ? filename.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80) : undefined,
    source,
    contributorName: input.contributorName?.trim().slice(0, 40) || undefined,
    contributorNote: input.contributorNote?.trim().slice(0, 280) || undefined,
    inviteId: input.inviteId,
    reviewState: input.reviewState ?? (source === 'contributor' ? 'pending' : 'accepted'),
    createdAt: now,
    updatedAt: now,
  });
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      memories: [memory, ...existing.memories],
      updatedAt: now,
      firstFilmStage: existing.firstFilmStage === 'idle' ? 'preparing_memories' : existing.firstFilmStage,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'memory_added',
          correlationId: memory.id.slice(0, 16),
          createdAt: now,
        }),
        ...existing.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return memory;
}

/**
 * Advance pending ingest jobs one step (worker:once / poll). No setTimeout.
 * On PROCESSING → READY for stills: orient + cap long edge into a durable sibling JPEG.
 * HEIC is converted to JPEG at upload complete; videos skip still normalize.
 */
async function advanceIngestJobsUnlocked(publicId: string): Promise<{
  tribute: Tribute | null;
  advanced: number;
}> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { tribute: null, advanced: 0 };
  }
  let advanced = 0;
  const now = new Date().toISOString();
  const memories: MemoryAsset[] = [];
  for (const memory of existing.memories) {
    if (isIngestTerminal(memory.ingestStatus)) {
      memories.push(memory);
      continue;
    }
    const nextStatus = nextIngestStatus(memory.ingestStatus);
    if (!nextStatus) {
      memories.push(memory);
      continue;
    }
    advanced += 1;
    const nextMemory = memoryAssetSchema.parse({
      ...memory,
      ingestStatus: nextStatus,
      updatedAt: now,
    });
    if (
      memory.ingestStatus === 'PROCESSING' &&
      nextStatus === 'READY' &&
      !isVideoMemory(memory) &&
      !(memory.contentType ?? '').toLowerCase().includes('heic') &&
      !(memory.contentType ?? '').toLowerCase().includes('heif')
    ) {
      const source = mediaFilePath(publicId, memory.id);
      const output = normalizedStillAbsolutePath(source);
      const normalized = await normalizeStillWithFfmpeg({
        sourceAbsolute: source,
        outputAbsolute: output,
      });
      // Normalize is best-effort: originals stay READY even if ffmpeg fails (honest non-block).
      if (!normalized.ok) {
        // Keep READY with raw bytes — do not fail the family for a grade-path miss.
      }
    }
    memories.push(nextMemory);
  }
  if (advanced === 0) {
    return { tribute: migrateTribute(existing as unknown as Record<string, unknown>), advanced: 0 };
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      memories,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { tribute: next, advanced };
}

async function attachMemoryBytesUnlocked(
  publicId: string,
  memoryId: string,
  input: { imagePath: string; contentType?: string; durationMs?: number; checksumSha256?: string },
): Promise<MemoryAsset | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  let updated: MemoryAsset | null = null;
  const memories = existing.memories.map((memory) => {
    if (memory.id !== memoryId) {
      return memory;
    }
    updated = memoryAssetSchema.parse({
      ...memory,
      imagePath: input.imagePath,
      contentType: input.contentType?.trim().slice(0, 120) || memory.contentType,
      checksumSha256: input.checksumSha256 ?? memory.checksumSha256,
      durationMs:
        typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
          ? Math.max(0, Math.round(input.durationMs))
          : memory.durationMs,
      failureCode: null,
      ingestStatus:
        memory.ingestStatus === 'PENDING_UPLOAD' ||
        memory.ingestStatus === 'UPLOADING' ||
        memory.ingestStatus === 'REJECTED'
          ? 'UPLOADED'
          : memory.ingestStatus,
      updatedAt: now,
    });
    return updated;
  });
  if (!updated) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      memories,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return updated;
}

async function markMemoryRejectedUnlocked(
  publicId: string,
  memoryId: string,
  failureCode: AssetUiFailureCode = 'rejected',
): Promise<MemoryAsset | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  let updated: MemoryAsset | null = null;
  const memories = existing.memories.map((memory) => {
    if (memory.id !== memoryId) {
      return memory;
    }
    updated = memoryAssetSchema.parse({
      ...memory,
      ingestStatus: 'REJECTED',
      failureCode,
      imagePath: '',
      updatedAt: now,
    });
    return updated;
  });
  if (!updated) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      memories,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return updated;
}

export type SaveTimelineResult =
  | { ok: true; tribute: Tribute }
  | { ok: false; reason: 'not_found' | 'missing_revision' | 'conflict'; timelineVersion: number; updatedAt: string };

/**
 * Persist TimelineContract with optimistic concurrency (Prompt 21).
 * Requires expectedVersion; never silently overwrites a newer revision.
 */
async function saveTimelineUnlocked(
  publicId: string,
  timeline: TimelineContract,
  input: { expectedVersion?: number; clientUpdatedAt?: string } = {},
): Promise<SaveTimelineResult> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found', timelineVersion: 0, updatedAt: '' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const publish = planTimelinePublish({
    currentVersion: current.timelineVersion,
    expectedVersion: input.expectedVersion,
  });
  if (publish.action === 'conflict') {
    return {
      ok: false,
      reason: 'conflict',
      timelineVersion: current.timelineVersion,
      updatedAt: current.updatedAt,
    };
  }
  if (input.expectedVersion === undefined) {
    return {
      ok: false,
      reason: 'missing_revision',
      timelineVersion: current.timelineVersion,
      updatedAt: current.updatedAt,
    };
  }
  const autosave = planAutosaveWrite({
    clientUpdatedAt: input.clientUpdatedAt ?? current.updatedAt,
    serverUpdatedAt: current.updatedAt,
    requireClientRevision: Boolean(input.clientUpdatedAt),
  });
  if (autosave.action === 'reject') {
    return {
      ok: false,
      reason: 'missing_revision',
      timelineVersion: current.timelineVersion,
      updatedAt: current.updatedAt,
    };
  }
  if (autosave.action === 'conflict') {
    return {
      ok: false,
      reason: 'conflict',
      timelineVersion: current.timelineVersion,
      updatedAt: current.updatedAt,
    };
  }
  const now = new Date().toISOString();
  const previous = current.timeline;
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      timeline,
      timelinePrevious: previous,
      timelineVersion: publish.nextVersion,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'timeline_edited',
          correlationId: hashTimeline(timeline).slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

async function undoTimelineUnlocked(
  publicId: string,
  expectedVersion: number,
): Promise<SaveTimelineResult> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found', timelineVersion: 0, updatedAt: '' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const publish = planTimelinePublish({
    currentVersion: current.timelineVersion,
    expectedVersion,
  });
  if (publish.action === 'conflict') {
    return {
      ok: false,
      reason: 'conflict',
      timelineVersion: current.timelineVersion,
      updatedAt: current.updatedAt,
    };
  }
  if (!current.timelinePrevious) {
    return {
      ok: false,
      reason: 'conflict',
      timelineVersion: current.timelineVersion,
      updatedAt: current.updatedAt,
    };
  }
  const now = new Date().toISOString();
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      timeline: current.timelinePrevious,
      timelinePrevious: null,
      timelineVersion: publish.nextVersion,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

/**
 * Owner removes a memory. Scenes that show it leave the current film too, so the film never
 * points at a file that is gone; intro and closing scenes stay. Stored bytes are cleaned by the
 * daily orphan sweep (hosted) because nothing references them any more.
 */
async function removeMemoryUnlocked(
  publicId: string,
  memoryId: string,
): Promise<{ ok: true; removedScenes: number } | { ok: false; reason: 'not_found' | 'memory_not_found' }> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) return { ok: false, reason: 'not_found' };
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  if (!current.memories.some((m) => m.id === memoryId)) {
    return { ok: false, reason: 'memory_not_found' };
  }
  const now = new Date().toISOString();
  let timeline = current.timeline;
  let removedScenes = 0;
  if (timeline) {
    const kept = timeline.scenes.filter(
      (scene) => !((scene.type === 'image' || scene.type === 'video') && scene.asset.assetId === memoryId),
    );
    removedScenes = timeline.scenes.length - kept.length;
    if (removedScenes > 0) {
      timeline = kept.length > 0 ? { ...timeline, scenes: kept } : null;
    }
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      memories: current.memories.filter((m) => m.id !== memoryId),
      enhancementRequests: current.enhancementRequests.filter((row) => row.memoryId !== memoryId),
      placementSuggestions: current.placementSuggestions.filter((row) => row.assetId !== memoryId),
      storyChapters: current.storyChapters.map((chapter) => ({
        ...chapter,
        memoryIds: chapter.memoryIds.filter((id) => id !== memoryId),
      })),
      ...(removedScenes > 0
        ? { timeline, timelinePrevious: current.timeline, timelineVersion: current.timelineVersion + 1 }
        : {}),
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'memory_removed',
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, removedScenes };
}

async function retryFailedMemoryUnlocked(
  publicId: string,
  memoryId: string,
): Promise<MemoryAsset | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  let updated: MemoryAsset | null = null;
  const memories = existing.memories.map((memory) => {
    if (memory.id !== memoryId) {
      return memory;
    }
    if (
      memory.ingestStatus !== 'FAILED_RETRYABLE' &&
      memory.ingestStatus !== 'FAILED_FINAL' &&
      !(memory.ingestStatus === 'REJECTED' && memory.failureCode === 'heic')
    ) {
      return memory;
    }
    updated = memoryAssetSchema.parse({
      ...memory,
      ingestStatus: 'UPLOADING',
      failureCode: null,
      updatedAt: now,
    });
    return updated;
  });
  if (!updated) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      memories,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return updated;
}

/** Minimum ready memories before Arrange can leave preparing_memories. */
export const FIRST_FILM_READY_PHOTO_THRESHOLD = 3;

export type FirstFilmStage =
  | 'idle'
  | 'preparing_memories'
  | 'building_story'
  | 'arranging_film'
  | 'finishing'
  | 'ready_to_review'
  | 'blocked';

/**
 * Explicit, durable first-film stage advance — no setTimeout fake processing.
 * On ready_to_review, publishes a validated TimelineContract snapshot.
 */
async function advanceFirstFilmUnlocked(
  publicId: string,
): Promise<
  | { ok: true; tribute: Tribute; stage: FirstFilmStage }
  | { ok: false; reason: 'not_found' | 'need_more_memories' | 'already_ready' | 'blocked' }
> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  if (existing.firstFilmStage === 'blocked') {
    return { ok: false, reason: 'blocked' };
  }
  if (existing.firstFilmStage === 'ready_to_review') {
    return { ok: false, reason: 'already_ready' };
  }
  const readyCount = existing.memories.filter((m) => m.ingestStatus === 'READY').length;
  if (readyCount < FIRST_FILM_READY_PHOTO_THRESHOLD) {
    return { ok: false, reason: 'need_more_memories' };
  }

  const transitions: Record<string, FirstFilmStage> = {
    idle: 'preparing_memories',
    preparing_memories: 'building_story',
    building_story: 'arranging_film',
    arranging_film: 'finishing',
    finishing: 'ready_to_review',
  };
  const nextStage = transitions[existing.firstFilmStage] ?? 'preparing_memories';
  const now = new Date().toISOString();
  let timeline = existing.timeline as TimelineContract | null;
  let timelineVersion = existing.timelineVersion;
  let timelinePrevious = existing.timelinePrevious;
  if (nextStage === 'ready_to_review') {
    const draft = migrateTribute(existing as unknown as Record<string, unknown>);
    timelinePrevious = existing.timeline;
    timeline = buildTimelineFromTribute(draft);
    // Attach AudioMix when soundtrack + rights already chosen (ceremony music path).
    if (timeline && draft.soundtrackTrackId && draft.musicRightsConfirmed) {
      try {
        const { applyCeremonyMusicToTimeline, planFromSoundtrack, parseStoredCeremonyMusicPlan } =
          await import('./ceremony-music-local');
        const plan =
          parseStoredCeremonyMusicPlan(draft.ceremonyMusicPlan) ??
          planFromSoundtrack(draft.soundtrackTrackId);
        timeline = applyCeremonyMusicToTimeline(timeline, plan);
      } catch {
        // Keep legacy music bed if mix propose fails — do not block first film.
      }
    }
    timelineVersion = existing.timelineVersion + 1;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      firstFilmStage: nextStage,
      timeline,
      timelinePrevious,
      timelineVersion,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next, stage: nextStage };
}

export function firstFilmProgress(stage: FirstFilmStage): {
  width: string;
  label: string;
  organised: boolean;
  prepared: boolean;
  finishing: boolean;
} {
  switch (stage) {
    case 'ready_to_review':
      return { width: '100%', label: 'Ready to review', organised: true, prepared: true, finishing: true };
    case 'finishing':
      return { width: '85%', label: 'Adding finishing touches', organised: true, prepared: true, finishing: false };
    case 'arranging_film':
      return { width: '64%', label: 'Preparing the scenes', organised: true, prepared: true, finishing: false };
    case 'building_story':
      return { width: '45%', label: 'Building the story', organised: true, prepared: false, finishing: false };
    case 'preparing_memories':
      return { width: '28%', label: 'Organising memories', organised: false, prepared: false, finishing: false };
    default:
      return { width: '10%', label: 'Waiting to begin', organised: false, prepared: false, finishing: false };
  }
}

export type EntitlementView = {
  active: boolean;
  packageKey: typeof MEMORIAL_PACK_PACKAGE_KEY | null;
  maxFinalRenders: number;
  retentionDays: number;
  allowsPrivatePlayback: boolean;
  source: 'local_fake' | 'stripe' | null;
};

export function entitlementView(tribute: Tribute | null): EntitlementView {
  const policy = memorialPackPolicy();
  if (!tribute?.entitlement) {
    return {
      active: false,
      packageKey: null,
      maxFinalRenders: policy.maxFinalRenders,
      retentionDays: policy.retentionDays,
      allowsPrivatePlayback: false,
      source: null,
    };
  }
  return {
    active: true,
    packageKey: tribute.entitlement.packageKey,
    maxFinalRenders: policy.maxFinalRenders,
    retentionDays: policy.retentionDays,
    allowsPrivatePlayback: policy.allowsPrivatePlayback,
    source: tribute.entitlement.source,
  };
}

async function fulfillLocalMemorialPackUnlocked(publicId: string): Promise<
  | { ok: true; tribute: Tribute }
  | { ok: false; reason: 'not_local' | 'not_found' | 'already_active' }
> {
  const env = creatorEnv();
  if (!canFulfillLocalFakeCheckout(env.APP_ENV)) {
    return { ok: false, reason: 'not_local' };
  }
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  if (existing.entitlement) {
    return { ok: false, reason: 'already_active' };
  }
  const now = new Date().toISOString();
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      entitlement: {
        packageKey: MEMORIAL_PACK_PACKAGE_KEY,
        grantedAt: now,
        source: 'local_fake',
      },
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'pack_fulfilled',
          createdAt: now,
        }),
        ...existing.activity,
      ].slice(0, 200),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

async function createPendingCheckoutOrderUnlocked(input: {
  orderId: string;
  projectPublicId: string;
  consumerPackId?: ProposedPlanId | null;
}): Promise<
  | { ok: true; order: CheckoutOrder; alreadyPaid: boolean }
  | { ok: false; reason: 'not_found' | 'invalid_package' }
> {
  const store = await readStore({ tributes: [input.projectPublicId] });
  const tribute = store.tributes[input.projectPublicId];
  if (!tribute) {
    return { ok: false, reason: 'not_found' };
  }
  const existing = store.orders[input.orderId];
  if (existing) {
    return { ok: true, order: existing, alreadyPaid: existing.status === 'PAID' };
  }
  const now = new Date().toISOString();
  const order = checkoutOrderSchema.parse({
    orderId: input.orderId,
    projectPublicId: input.projectPublicId,
    packageKey: MEMORIAL_PACK_PACKAGE_KEY,
    consumerPackId: input.consumerPackId ?? tribute.selectedConsumerPackId ?? null,
    status: 'PENDING',
    providerCheckoutId: null,
    createdAt: now,
    paidAt: null,
  });
  store.orders[input.orderId] = order;
  await writeStore(store);
  return { ok: true, order, alreadyPaid: false };
}

async function attachCheckoutSessionIdUnlocked(
  orderId: string,
  providerCheckoutId: string,
): Promise<CheckoutOrder | null> {
  const store = await readStore({ tributes: [] });
  const order = store.orders[orderId];
  if (!order) {
    return null;
  }
  const next = checkoutOrderSchema.parse({
    ...order,
    providerCheckoutId,
  });
  store.orders[orderId] = next;
  await writeStore(store);
  return next;
}

/**
 * Idempotent Stripe webhook fulfillment — grants Memorial Pack via domain ceremony policy.
 * Never grants from browser redirect alone.
 */
async function applyStripeCheckoutCommerceUnlocked(input: {
  providerEventId: string;
  eventType: CommerceEventType;
  orderId: string;
  projectPublicId?: string | null;
  providerCheckoutId?: string | null;
  consumerPackId?: ProposedPlanId | null;
}): Promise<
  | { ok: true; orderStatus: string; duplicate?: boolean }
  | { ok: false; reason: 'not_found' | 'persist_failed' }
> {
  const head = await readStore({ tributes: [] });
  const targetId = head.orders[input.orderId]?.projectPublicId ?? input.projectPublicId ?? null;
  const store = targetId ? await readStore({ tributes: [targetId] }) : head;
  if (store.paymentEvents[input.providerEventId]) {
    const order = store.orders[input.orderId];
    return { ok: true, orderStatus: order?.status ?? 'duplicate', duplicate: true };
  }
  let order = store.orders[input.orderId];
  if (!order) {
    const projectPublicId = input.projectPublicId;
    if (!projectPublicId || !store.tributes[projectPublicId]) {
      return { ok: false, reason: 'not_found' };
    }
    const now = new Date().toISOString();
    order = checkoutOrderSchema.parse({
      orderId: input.orderId,
      projectPublicId,
      packageKey: MEMORIAL_PACK_PACKAGE_KEY,
      consumerPackId: input.consumerPackId ?? null,
      status: 'PENDING',
      providerCheckoutId: input.providerCheckoutId ?? null,
      createdAt: now,
      paidAt: null,
    });
    store.orders[input.orderId] = order;
  }

  const nextStatus = nextOrderStatus(order.status, input.eventType);
  const now = new Date().toISOString();
  store.paymentEvents[input.providerEventId] = paymentEventSchema.parse({
    providerEventId: input.providerEventId,
    eventType: input.eventType,
    orderId: input.orderId,
    processedAt: now,
  });
  const paidConsumerPackId = input.consumerPackId ?? order.consumerPackId ?? null;
  store.orders[input.orderId] = checkoutOrderSchema.parse({
    ...order,
    consumerPackId: paidConsumerPackId,
    status: nextStatus,
    providerCheckoutId: input.providerCheckoutId ?? order.providerCheckoutId,
    paidAt: nextStatus === 'PAID' ? now : order.paidAt,
  });

  const tribute = store.tributes[order.projectPublicId];
  if (!tribute) {
    return { ok: false, reason: 'not_found' };
  }

  if (input.eventType === 'checkout.completed' && nextStatus === 'PAID') {
    if (!tribute.entitlement) {
      store.tributes[order.projectPublicId] = migrateTribute(
        tributeSchema.parse({
          ...tribute,
          selectedConsumerPackId: paidConsumerPackId ?? tribute.selectedConsumerPackId,
          entitlement: {
            packageKey: MEMORIAL_PACK_PACKAGE_KEY,
            grantedAt: now,
            source: 'stripe',
            orderId: input.orderId,
          },
          activity: [
            activityEventSchema.parse({
              id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
              code: 'pack_fulfilled',
              createdAt: now,
            }),
            ...tribute.activity,
          ].slice(0, 200),
          updatedAt: now,
        }) as unknown as Record<string, unknown>,
      );
    } else if (paidConsumerPackId && tribute.selectedConsumerPackId !== paidConsumerPackId) {
      store.tributes[order.projectPublicId] = migrateTribute(
        tributeSchema.parse({
          ...tribute,
          selectedConsumerPackId: paidConsumerPackId,
          updatedAt: now,
        }) as unknown as Record<string, unknown>,
      );
    }
  } else if (shouldRevokeEntitlement(nextStatus)) {
    const current = store.tributes[order.projectPublicId];
    if (current?.entitlement?.source === 'stripe') {
      store.tributes[order.projectPublicId] = migrateTribute(
        tributeSchema.parse({
          ...current,
          entitlement: null,
          updatedAt: now,
        }) as unknown as Record<string, unknown>,
      );
    }
  }

  await writeStore(store);
  return { ok: true, orderStatus: nextStatus };
}

/**
 * Eleanor fixture seed — local APP_ENV only. Never returned as a default production tribute.
 */
async function seedEleanorFixtureUnlocked(): Promise<
  | { ok: true; tribute: Tribute }
  | { ok: false; reason: 'not_local' }
> {
  const env = creatorEnv();
  if (!canFulfillLocalFakeCheckout(env.APP_ENV)) {
    return { ok: false, reason: 'not_local' };
  }
  const now = new Date().toISOString();
  const publicId = createProjectPublicId();
  const memories: MemoryAsset[] = [
    { id: 'mem_fixture_b', title: 'A little girl with a big smile', year: '1948', ingestStatus: 'READY', failureCode: null, imagePath: '/fixtures/memory-b.png', source: 'owner', reviewState: 'accepted', createdAt: now, updatedAt: now },
    { id: 'mem_fixture_a', title: 'A day to remember', year: '1966', ingestStatus: 'READY', failureCode: null, imagePath: '/fixtures/memory-a.png', source: 'owner', reviewState: 'accepted', createdAt: now, updatedAt: now },
    { id: 'mem_fixture_f', title: 'Together from the start', year: '1971', ingestStatus: 'READY', failureCode: null, imagePath: '/fixtures/memory-f.png', source: 'owner', reviewState: 'accepted', createdAt: now, updatedAt: now },
    { id: 'mem_fixture_d', title: 'Summer with the family', year: '1988', ingestStatus: 'READY', failureCode: null, imagePath: '/fixtures/memory-d.png', source: 'contributor', contributorName: 'Sophie', reviewState: 'accepted', createdAt: now, updatedAt: now },
    { id: 'mem_fixture_e', title: 'Afternoons outdoors', year: '1996', ingestStatus: 'READY', failureCode: null, imagePath: '/fixtures/memory-e.png', source: 'owner', reviewState: 'accepted', createdAt: now, updatedAt: now },
    { id: 'mem_fixture_c', title: 'A favourite afternoon', year: '2018', ingestStatus: 'READY', failureCode: null, imagePath: '/fixtures/memory-c.png', source: 'owner', reviewState: 'accepted', createdAt: now, updatedAt: now },
  ];
  const draft = migrateTribute(
    tributeSchema.parse({
      publicId,
      displayName: 'Eleanor Williams',
      bornLabel: '1948',
      rememberedLabel: '2025',
      about: 'A loving mum, a wonderful grandmother, and someone who made every room feel warmer.',
      ownerInitial: 'S',
      themeKey: 'timeless',
      firstFilmStage: 'ready_to_review',
      collectionStatus: 'OPEN',
      memories,
      invites: [],
      shares: [],
      renderJobs: [],
      members: [
        {
          id: `mbr_owner_${publicId.slice(-8)}`,
          label: 'Owner',
          role: 'owner',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        },
      ],
      activity: [
        {
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'tribute_created',
          createdAt: now,
        },
      ],
      ceremonyChecklist: {
        downloadDevice: false,
        testVenue: false,
        soundtrackCleared: false,
        updatedAt: null,
      },
      timeline: null,
      timelinePrevious: null,
      timelineVersion: 0,
      finalRendersUsed: 0,
      entitlement: null,
      isFixtureSeed: true,
      createdAt: now,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  const timeline = buildTimelineFromTribute(draft);
  const tribute = { ...draft, timeline, timelineVersion: 1 };
  const store = await readStore({ tributes: [] });
  store.tributes[publicId] = tribute;
  await writeStore(store);
  return { ok: true, tribute };
}

export function lifeSpanLabel(tribute: Tribute): string {
  return lifeSpanFromLabels(tribute);
}

export function memoryCount(tribute: Tribute): number {
  return tribute.memories.filter((m) => m.purpose !== 'song').length;
}

export function readyMemoryCount(tribute: Tribute): number {
  return tribute.memories.filter((m) => m.ingestStatus === 'READY' && m.purpose !== 'song').length;
}

export function hasInFlightIngest(tribute: Tribute): boolean {
  return tribute.memories.some((m) => {
    const ui = mapAssetStatusToUi(m.ingestStatus);
    return ui === 'uploading' || ui === 'processing' || ui === 'queued';
  });
}

async function persistContributorInviteUnlocked(
  publicId: string,
  invite: StoredContributorInvite,
): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const roomyInvites = makeRoom(existing.invites, 50, (row) => Boolean(row.revokedAt) || isPast(row.expiresAt));
  if (!roomyInvites) {
    return null;
  }
  const now = new Date().toISOString();
  // First invite opens collection; never silently reopen a LOCKED collection.
  const collectionStatus =
    existing.collectionStatus === 'NOT_STARTED' ? 'OPEN' : existing.collectionStatus;
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      collectionStatus,
      invites: [invite, ...roomyInvites],
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'invite_created',
          correlationId: invite.id.slice(0, 16),
          createdAt: now,
        }),
        ...existing.activity,
      ].slice(0, 200),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return next;
}

/**
 * Prompt 06 / MV-072 — owner lock/open for contributor collection.
 * Uses domain `nextCollectionStatus`; guest redeem already denies LOCKED.
 */
async function setTributeCollectionStatusUnlocked(
  publicId: string,
  action: 'open' | 'lock',
): Promise<{ tribute: Tribute; collectionStatus: CollectionStatus } | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const collectionStatus = nextCollectionStatus(current.collectionStatus, action);
  const now = new Date().toISOString();
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      collectionStatus,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: action === 'lock' ? 'collection_locked' : 'collection_opened',
          correlationId: publicId.slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { tribute: next, collectionStatus };
}

async function revokeContributorInviteUnlocked(
  publicId: string,
  inviteId: string,
): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  let found = false;
  const invites = existing.invites.map((invite) => {
    if (invite.id !== inviteId) {
      return invite;
    }
    found = true;
    return contributorInviteSchema.parse({ ...invite, revokedAt: now });
  });
  if (!found) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      invites,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return next;
}

export async function findInviteByTokenHash(
  tokenHash: string,
): Promise<{ tribute: Tribute; invite: StoredContributorInvite } | null> {
  const id = await tributeIdForToken('invites', tokenHash);
  if (!id) return null;
  const store = await readStore({ tributes: [id] });
  for (const tribute of Object.values(store.tributes)) {
    const migrated = migrateTribute(tribute as unknown as Record<string, unknown>);
    const invite = migrated.invites.find((row) => row.tokenHash === tokenHash);
    if (invite) {
      return { tribute: migrated, invite };
    }
  }
  return null;
}

async function incrementInviteUseUnlocked(
  publicId: string,
  inviteId: string,
): Promise<StoredContributorInvite | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  let updated: StoredContributorInvite | null = null;
  const invites = existing.invites.map((invite) => {
    if (invite.id !== inviteId) {
      return invite;
    }
    updated = contributorInviteSchema.parse({
      ...invite,
      useCount: invite.useCount + 1,
    });
    return updated;
  });
  if (!updated) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      invites,
      updatedAt: new Date().toISOString(),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return updated;
}

async function createGuestSessionUnlocked(input: {
  inviteId: string;
  tributePublicId: string;
  expiresAt: string;
}): Promise<GuestSession> {
  const store = await readStore({ tributes: [] });
  const now = new Date().toISOString();
  const session = guestSessionSchema.parse({
    sessionId: `gs_${crypto.randomUUID().replace(/-/g, '')}`,
    inviteId: input.inviteId,
    tributePublicId: input.tributePublicId,
    expiresAt: input.expiresAt,
    createdAt: now,
  });
  store.guestSessions[session.sessionId] = session;
  await writeStore(store);
  return session;
}

export async function getGuestSession(sessionId: string): Promise<GuestSession | null> {
  if (!sessionId || sessionId.length < 16) {
    return null;
  }
  const store = await readStore({ tributes: [] });
  const session = store.guestSessions[sessionId];
  if (!session) {
    return null;
  }
  if (Date.parse(session.expiresAt) <= Date.now()) {
    return null;
  }
  return session;
}

async function persistPrivateShareUnlocked(
  publicId: string,
  share: StoredPrivateShare,
): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const roomyShares = makeRoom(existing.shares, 50, (row) => Boolean(row.revokedAt) || isPast(row.expiresAt));
  if (!roomyShares) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      shares: [share, ...roomyShares],
      updatedAt: new Date().toISOString(),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return next;
}

async function revokePrivateShareUnlocked(
  publicId: string,
  shareId: string,
): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  let found = false;
  const shares = existing.shares.map((share) => {
    if (share.id !== shareId) {
      return share;
    }
    found = true;
    return privateShareSchema.parse({ ...share, revokedAt: now });
  });
  if (!found) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      shares,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return next;
}

export async function findShareByTokenHash(
  tokenHash: string,
): Promise<{ tribute: Tribute; share: StoredPrivateShare } | null> {
  const id = await tributeIdForToken('shares', tokenHash);
  if (!id) return null;
  const store = await readStore({ tributes: [id] });
  for (const tribute of Object.values(store.tributes)) {
    const migrated = migrateTribute(tribute as unknown as Record<string, unknown>);
    const share = migrated.shares.find((row) => row.tokenHash === tokenHash);
    if (share) {
      return { tribute: migrated, share };
    }
  }
  return null;
}

async function setMemoryReviewStateUnlocked(
  publicId: string,
  memoryId: string,
  reviewState: 'accepted' | 'declined',
): Promise<MemoryAsset | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  let updated: MemoryAsset | null = null;
  const memories = existing.memories.map((memory) => {
    if (memory.id !== memoryId) {
      return memory;
    }
    updated = memoryAssetSchema.parse({
      ...memory,
      reviewState,
      updatedAt: now,
    });
    return updated;
  });
  if (!updated) {
    return null;
  }
  // "Add to film" and "Keep aside" change the film itself when one exists.
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const filmBefore = current.timeline;
  const filmAfter = filmBefore ? withMemoryInFilm(filmBefore, updated, reviewState === 'accepted') : null;
  const filmChanged = Boolean(filmBefore && filmAfter && filmAfter !== filmBefore);
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      memories,
      ...(filmChanged
        ? { timeline: filmAfter, timelinePrevious: filmBefore, timelineVersion: current.timelineVersion + 1 }
        : {}),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return updated;
}

async function replaceRenderJobsUnlocked(
  publicId: string,
  renderJobs: StoredRenderJob[],
  extras: Partial<Pick<Tribute, 'finalRendersUsed' | 'activity'>> = {},
): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      ...extras,
      renderJobs,
      updatedAt: new Date().toISOString(),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return next;
}

async function updateCeremonyChecklistUnlocked(
  publicId: string,
  patch: Partial<Pick<CeremonyChecklist, 'downloadDevice' | 'testVenue' | 'soundtrackCleared'>>,
): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      ceremonyChecklist: {
        ...existing.ceremonyChecklist,
        ...patch,
        updatedAt: now,
      },
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'checklist_updated',
          createdAt: now,
        }),
        ...existing.activity,
      ].slice(0, 200),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return next;
}

async function addMemberUnlocked(
  publicId: string,
  input: { label: string; role: 'editor' | 'viewer' },
): Promise<StoredMember | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  const member = memberSchema.parse({
    id: `mbr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    label: input.label.trim().slice(0, 80),
    role: input.role,
    status: 'invited',
    createdAt: now,
    updatedAt: now,
  });
  const roomyMembers = makeRoom(existing.members, 40, (row) => row.status === 'revoked');
  if (!roomyMembers) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      members: [member, ...roomyMembers],
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'member_added',
          correlationId: member.id.slice(0, 16),
          createdAt: now,
        }),
        ...existing.activity,
      ].slice(0, 200),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return member;
}

async function revokeMemberUnlocked(publicId: string, memberId: string): Promise<StoredMember | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return null;
  }
  const now = new Date().toISOString();
  let updated: StoredMember | null = null;
  const members = existing.members.map((member) => {
    if (member.id !== memberId || member.role === 'owner') {
      return member;
    }
    updated = memberSchema.parse({ ...member, status: 'revoked', updatedAt: now });
    return updated;
  });
  if (!updated) {
    return null;
  }
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      members,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return updated;
}

export function readyFinalRender(tribute: Tribute | null): StoredRenderJob | null {
  if (!tribute) return null;
  return (
    tribute.renderJobs.find((job) => job.kind === 'final' && job.status === 'READY' && job.outputVerified) ??
    null
  );
}

/** Deterministic chapter suggestion from ready memories — never invents facts. */
export function deriveStoryChapters(tribute: Tribute): Tribute['storyChapters'] {
  const ready = tribute.memories.filter((m) => m.ingestStatus === 'READY' && m.reviewState !== 'declined');
  if (ready.length === 0) {
    return [];
  }
  const buckets = new Map<string, MemoryAsset[]>();
  for (const memory of ready) {
    const year = Number.parseInt(memory.year, 10);
    let key = 'unknown';
    if (Number.isFinite(year)) {
      if (year < 1970) key = 'early';
      else if (year < 1990) key = 'middle';
      else if (year < 2010) key = 'later';
      else key = 'recent';
    }
    const list = buckets.get(key) ?? [];
    list.push(memory);
    buckets.set(key, list);
  }
  const title = (key: string) => automaticChapterTitle(key, tribute.locale);
  const order = ['early', 'middle', 'later', 'recent', 'unknown'];
  return order.flatMap((key, index) => {
    const memories = buckets.get(key);
    if (!memories?.length) return [];
    const years = memories.map((m) => m.year).filter(Boolean);
    return [
      {
        id: String(index + 1).padStart(2, '0'),
        title: title(key),
        yearHint: years[0] ?? '',
        memoryIds: memories.map((m) => m.id),
      },
    ];
  });
}

export async function ensureStoryChapters(publicId: string): Promise<Tribute | null> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) return null;
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  if (current.storyChapters.length > 0) {
    return current;
  }
  const chapters = deriveStoryChapters(current);
  return updateTribute(publicId, { storyChapters: chapters });
}

async function requestLocalEnhancementUnlocked(
  publicId: string,
  memoryId: string,
): Promise<
  | { ok: true; request: Tribute['enhancementRequests'][number] }
  | { ok: false; reason: 'not_found' | 'no_consent' | 'memory_not_found' }
> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) return { ok: false, reason: 'not_found' };
  if (!existing.enhancementConsentLocal) {
    return { ok: false, reason: 'no_consent' };
  }
  if (!existing.memories.some((m) => m.id === memoryId)) {
    return { ok: false, reason: 'memory_not_found' };
  }
  // One live request per memory: repeating the call must not queue more ffmpeg work or push older requests out.
  const reusable = existing.enhancementRequests.find(
    (row) => row.memoryId === memoryId && ['queued', 'processing', 'ready_local'].includes(row.status),
  );
  if (reusable) {
    return { ok: true, request: reusable };
  }
  const now = new Date().toISOString();
  const request = {
    id: `enh_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    memoryId,
    status: 'queued' as const,
    note: 'Queued for local pixel ops only — generative enhancement is not available.',
    variantPath: null,
    approvedForFilm: false,
    createdAt: now,
    updatedAt: now,
  };
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      enhancementRequests: [request, ...existing.enhancementRequests].slice(0, 100),
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { ok: true, request };
}

/**
 * Advance one enhancement request. Local ffmpeg pixel-ops may produce ready_local.
 * Generative reconstruction stays unavailable and is never marked COMPLETE.
 */
async function advanceEnhancementOnceUnlocked(publicId: string): Promise<{
  advanced: Tribute['enhancementRequests'][number] | null;
  note: string;
}> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { advanced: null, note: 'not_found' };
  }
  const target = existing.enhancementRequests.find(
    (r) => r.status === 'queued' || r.status === 'processing',
  );
  if (!target) {
    return { advanced: null, note: 'idle' };
  }
  const now = new Date().toISOString();
  let nextStatus: Tribute['enhancementRequests'][number]['status'] = target.status;
  let note = '';
  let variantPath: string | null = target.variantPath ?? null;
  if (target.status === 'queued') {
    nextStatus = 'processing';
    note = 'processing_local';
  } else {
    const memory = existing.memories.find((m) => m.id === target.memoryId);
    if (!memory) {
      nextStatus = 'unavailable';
      note = 'memory_missing — original kept; generative reconstruction blocked (not COMPLETE)';
    } else {
      const { runLocalPixelOps } = await import('./pixel-ops');
      const ops = await runLocalPixelOps({
        sourceSrc: memory.imagePath,
        tributePublicId: publicId,
        requestId: target.id,
      });
      if (ops.ok) {
        nextStatus = 'ready_local';
        variantPath = ops.relativePath;
        note = 'local_pixel_ops_ready — contrast/brightness only; generative AI not COMPLETE';
      } else {
        nextStatus = 'unavailable';
        note = `local_pixel_ops_failed:${ops.reason} — original kept; generative reconstruction blocked (not COMPLETE)`;
      }
    }
  }
  const requests = existing.enhancementRequests.map((r) =>
    r.id === target.id
      ? {
          ...r,
          status: nextStatus,
          note,
          variantPath,
          updatedAt: now,
        }
      : r,
  );
  const next = migrateTribute(
    tributeSchema.parse({
      ...existing,
      enhancementRequests: requests,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return { advanced: requests.find((r) => r.id === target.id) ?? null, note };
}

export type ApplyEnhancementToFilmResult =
  | {
      ok: true;
      tribute: Tribute;
      scenesUpdated: number;
      request: Tribute['enhancementRequests'][number];
      filmSrc: string;
    }
  | {
      ok: false;
      reason:
        | 'not_found'
        | 'request_not_found'
        | 'not_ready'
        | 'no_timeline'
        | 'asset_not_in_timeline'
        | 'variant_missing';
    };

/**
 * Family-approved local enhancement → TimelineContract bind (Prompt 07 / MV-107 path).
 * Sets encode-safe `/api/enhancement/variant/{id}` src + enhancementVariantId.
 * Original memory bytes stay immutable. Generative Finish stays not COMPLETE.
 */
async function applyEnhancementToFilmUnlocked(
  publicId: string,
  requestId: string,
): Promise<ApplyEnhancementToFilmResult> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const request = current.enhancementRequests.find((r) => r.id === requestId);
  if (!request) {
    return { ok: false, reason: 'request_not_found' };
  }
  if (request.status !== 'ready_local' || !request.variantPath) {
    return { ok: false, reason: 'not_ready' };
  }
  const timeline = current.timeline as TimelineContract | null;
  if (!timeline) {
    return { ok: false, reason: 'no_timeline' };
  }

  const { enhancementVariantAbsolutePath, enhancementVariantPublicPath } = await import('./local-encode');
  const absolute = path.isAbsolute(request.variantPath)
    ? request.variantPath
    : path.join(/* turbopackIgnore: true */ process.cwd(), request.variantPath);
  const expected = enhancementVariantAbsolutePath(publicId, request.id);
  let variantBytesOk = false;
  try {
    await access(absolute);
    variantBytesOk = true;
  } catch {
    try {
      await access(expected);
      variantBytesOk = true;
    } catch {
      variantBytesOk = false;
    }
  }
  if (!variantBytesOk) {
    return { ok: false, reason: 'variant_missing' };
  }

  const filmSrc = enhancementVariantPublicPath(request.id);
  let scenesUpdated = 0;
  const nextScenes = timeline.scenes.map((scene) => {
    if (scene.type !== 'image' && scene.type !== 'video') {
      return scene;
    }
    if (scene.asset.assetId !== request.memoryId) {
      return scene;
    }
    scenesUpdated += 1;
    return {
      ...scene,
      asset: {
        ...scene.asset,
        src: filmSrc,
        enhancementVariantId: request.id,
      },
    };
  });
  if (scenesUpdated === 0) {
    return { ok: false, reason: 'asset_not_in_timeline' };
  }

  let nextTimeline: TimelineContract;
  try {
    nextTimeline = parseTimelineContract({
      ...timeline,
      scenes: nextScenes,
    });
  } catch {
    return { ok: false, reason: 'no_timeline' };
  }

  const now = new Date().toISOString();
  const note =
    'approved_for_film — local pixel-ops bound into TimelineContract; generative AI / Finish not COMPLETE';
  const requests = current.enhancementRequests.map((r) =>
    r.id === request.id
      ? {
          ...r,
          approvedForFilm: true,
          note,
          updatedAt: now,
        }
      : r,
  );
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      enhancementRequests: requests,
      timeline: nextTimeline,
      timelinePrevious: timeline,
      timelineVersion: current.timelineVersion + 1,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'enhancement_film_bound',
          correlationId: request.id.slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  const bound = next.enhancementRequests.find((r) => r.id === request.id)!;
  return {
    ok: true,
    tribute: next,
    scenesUpdated,
    request: bound,
    filmSrc,
  };
}

export type RevertEnhancementFromFilmResult =
  | {
      ok: true;
      tribute: Tribute;
      scenesUpdated: number;
      request: Tribute['enhancementRequests'][number];
    }
  | {
      ok: false;
      reason:
        | 'not_found'
        | 'request_not_found'
        | 'no_timeline'
        | 'not_bound'
        | 'memory_not_found';
    };

/**
 * Reversible film bind: restore original memory src and clear enhancementVariantId.
 * Original bytes were never overwritten. Generative restoration stays unavailable.
 */
async function revertEnhancementFromFilmUnlocked(
  publicId: string,
  requestId: string,
): Promise<RevertEnhancementFromFilmResult> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const request = current.enhancementRequests.find((r) => r.id === requestId);
  if (!request) {
    return { ok: false, reason: 'request_not_found' };
  }
  const timeline = current.timeline as TimelineContract | null;
  if (!timeline) {
    return { ok: false, reason: 'no_timeline' };
  }
  const memory = current.memories.find((m) => m.id === request.memoryId);
  if (!memory) {
    return { ok: false, reason: 'memory_not_found' };
  }

  let scenesUpdated = 0;
  const nextScenes = timeline.scenes.map((scene) => {
    if (scene.type !== 'image' && scene.type !== 'video') {
      return scene;
    }
    const boundToVariant =
      scene.asset.assetId === request.memoryId &&
      (scene.asset.enhancementVariantId === request.id ||
        scene.asset.src.includes(`/api/enhancement/variant/${request.id}`));
    if (!boundToVariant) {
      return scene;
    }
    scenesUpdated += 1;
    const { enhancementVariantId: _removed, ...assetRest } = scene.asset;
    void _removed;
    return {
      ...scene,
      asset: {
        ...assetRest,
        src: memory.imagePath,
      },
    };
  });
  if (scenesUpdated === 0 && !request.approvedForFilm) {
    return { ok: false, reason: 'not_bound' };
  }

  let nextTimeline = timeline;
  if (scenesUpdated > 0) {
    try {
      nextTimeline = parseTimelineContract({
        ...timeline,
        scenes: nextScenes,
      });
    } catch {
      return { ok: false, reason: 'no_timeline' };
    }
  }

  const now = new Date().toISOString();
  const note =
    'reverted_from_film — original photograph restored in TimelineContract; local variant kept for compare; generative AI not COMPLETE';
  const requests = current.enhancementRequests.map((r) =>
    r.id === request.id
      ? {
          ...r,
          approvedForFilm: false,
          note,
          updatedAt: now,
        }
      : r,
  );
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      enhancementRequests: requests,
      timeline: nextTimeline,
      timelinePrevious: scenesUpdated > 0 ? timeline : current.timelinePrevious,
      timelineVersion: scenesUpdated > 0 ? current.timelineVersion + 1 : current.timelineVersion,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'enhancement_film_reverted',
          correlationId: request.id.slice(0, 16),
          createdAt: now,
        }),
        ...current.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[publicId] = next;
  await writeStore(store);
  return {
    ok: true,
    tribute: next,
    scenesUpdated,
    request: next.enhancementRequests.find((r) => r.id === request.id)!,
  };
}

export type RejectEnhancementResult =
  | {
      ok: true;
      tribute: Tribute;
      request: Tribute['enhancementRequests'][number];
      filmReverted: boolean;
    }
  | {
      ok: false;
      reason: 'not_found' | 'request_not_found';
    };

/**
 * Family rejects a local improvement. If it was bound into the film, restore originals first.
 * Does not invent generative alternatives.
 */
async function rejectEnhancementRequestUnlocked(
  publicId: string,
  requestId: string,
): Promise<RejectEnhancementResult> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const request = current.enhancementRequests.find((r) => r.id === requestId);
  if (!request) {
    return { ok: false, reason: 'request_not_found' };
  }

  let working = current;
  let filmReverted = false;
  if (request.approvedForFilm) {
    const reverted = await revertEnhancementFromFilm(publicId, requestId);
    if (reverted.ok) {
      working = reverted.tribute;
      filmReverted = true;
    } else {
      // Reload after concurrent miss; still allow reject of the preview itself.
      const reloaded = await getTribute(publicId);
      if (reloaded) working = reloaded;
    }
  }

  const now = new Date().toISOString();
  const requests = working.enhancementRequests.map((r) =>
    r.id === requestId
      ? {
          ...r,
          status: 'rejected' as const,
          approvedForFilm: false,
          note: 'rejected_by_family — original kept; generative reconstruction not offered',
          updatedAt: now,
        }
      : r,
  );
  const next = migrateTribute(
    tributeSchema.parse({
      ...working,
      enhancementRequests: requests,
      updatedAt: now,
      activity: [
        activityEventSchema.parse({
          id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          code: 'enhancement_rejected',
          correlationId: requestId.slice(0, 16),
          createdAt: now,
        }),
        ...working.activity,
      ].slice(0, 200),
    }) as unknown as Record<string, unknown>,
  );
  const latest = await readStore({ tributes: [publicId] });
  latest.tributes[publicId] = next;
  await writeStore(latest);
  return {
    ok: true,
    tribute: next,
    request: next.enhancementRequests.find((r) => r.id === requestId)!,
    filmReverted,
  };
}

/**
 * Advance queued → processing → ready_local/unavailable without exposing a family "job" control.
 * Caps steps so a stuck queue cannot loop forever.
 */
export async function advanceEnhancementUntilSettled(
  publicId: string,
  requestId: string,
  maxSteps = 4,
): Promise<{
  request: Tribute['enhancementRequests'][number] | null;
  note: string;
}> {
  let lastNote = 'idle';
  for (let step = 0; step < maxSteps; step += 1) {
    const tribute = await getTribute(publicId);
    const row = tribute?.enhancementRequests.find((r) => r.id === requestId);
    if (!row) {
      return { request: null, note: 'request_not_found' };
    }
    if (row.status !== 'queued' && row.status !== 'processing') {
      return { request: row, note: row.note || lastNote };
    }
    const advanced = await advanceEnhancementOnce(publicId);
    lastNote = advanced.note;
    if (!advanced.advanced || advanced.advanced.id !== requestId) {
      // Another job was ahead; keep stepping within the cap.
      continue;
    }
  }
  const finalTribute = await getTribute(publicId);
  return {
    request: finalTribute?.enhancementRequests.find((r) => r.id === requestId) ?? null,
    note: lastNote,
  };
}

async function deleteTributeUnlocked(publicId: string): Promise<boolean> {
  const store = await readStore({ tributes: [publicId] });
  const existing = store.tributes[publicId];
  if (!existing || !actorAllowsTribute(existing.ownerAccountId)) {
    return false;
  }
  delete store.tributes[publicId];
  // Drop guest sessions bound to this tribute.
  for (const [sid, session] of Object.entries(store.guestSessions)) {
    if (session.tributePublicId === publicId) {
      delete store.guestSessions[sid];
    }
  }
  await writeStore(store);
  return true;
}

export async function listTributeSummaries(): Promise<
  Array<{
    publicId: string;
    displayName: string;
    updatedAt: string;
    locale: Tribute['locale'];
    firstFilmStage: Tribute['firstFilmStage'];
    memoryCount: number;
    entitlementActive: boolean;
    hasReadyFinal: boolean;
    readyJobId: string | null;
    hasPoster: boolean;
    /** A ready photograph to show when there is no film poster yet. */
    coverPath: string | null;
  }>
> {
  const all = await listTributes();
  return all.map((t) => {
    const ready = readyFinalRender(t);
    return {
      publicId: t.publicId,
      displayName: t.displayName,
      updatedAt: t.updatedAt,
      locale: t.locale,
      firstFilmStage: t.firstFilmStage,
      memoryCount: t.memories.length,
      entitlementActive: Boolean(t.entitlement),
      hasReadyFinal: Boolean(ready),
      readyJobId: ready?.id ?? null,
      hasPoster: Boolean(ready?.posterPath),
      coverPath:
        t.memories.find(
          (m) =>
            m.purpose !== 'song' &&
            m.ingestStatus === 'READY' &&
            Boolean(m.imagePath) &&
            (!m.contentType || m.contentType.startsWith('image/')),
        )?.imagePath ?? null,
    };
  });
}

/**
 * Persist collab inbox fields (placement / decisions / tasks) with optional
 * timeline publish for family-confirmed placement apply/revert.
 */
async function persistCollaborationStateUnlocked(input: {
  publicId: string;
  placementSuggestions?: StoredPlacementSuggestion[];
  collaborationDecisions?: StoredCollaborationDecision[];
  collaborationTasks?: StoredCollaborationTask[];
  timeline?: TimelineContract;
  activityCode?: ActivityEvent['code'];
  correlationId?: string;
}): Promise<{ ok: true; tribute: Tribute } | { ok: false; reason: 'not_found' }> {
  const store = await readStore({ tributes: [input.publicId] });
  const existing = store.tributes[input.publicId];
  if (!existing) {
    return { ok: false, reason: 'not_found' };
  }
  const current = migrateTribute(existing as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  const activity =
    input.activityCode != null
      ? [
          activityEventSchema.parse({
            id: `act_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
            code: input.activityCode,
            correlationId: input.correlationId?.slice(0, 16),
            createdAt: now,
          }),
          ...current.activity,
        ].slice(0, 200)
      : current.activity;
  const next = migrateTribute(
    tributeSchema.parse({
      ...current,
      placementSuggestions: input.placementSuggestions ?? current.placementSuggestions,
      collaborationDecisions: input.collaborationDecisions ?? current.collaborationDecisions,
      collaborationTasks: input.collaborationTasks ?? current.collaborationTasks,
      ...(input.timeline
        ? {
            timeline: input.timeline,
            timelinePrevious: current.timeline,
            timelineVersion: current.timelineVersion + 1,
          }
        : {}),
      activity,
      updatedAt: now,
    }) as unknown as Record<string, unknown>,
  );
  store.tributes[input.publicId] = next;
  await writeStore(store);
  return { ok: true, tribute: next };
}

export type { InviteScope, ShareScope };

/** Unscoped (system use only, e.g. the cleanup cron): every tribute with the asset ids it references. */
export async function listTributeAssetIndex(): Promise<Array<{ publicId: string; assetIds: Set<string> }>> {
  const store = await readStoreUnscoped();
  return Object.values(store.tributes).map((raw) => {
    const t = raw as unknown as { publicId: string; memories?: Array<{ assetId?: string }> };
    return {
      publicId: t.publicId,
      assetIds: new Set((t.memories ?? []).map((m) => m.assetId).filter((id): id is string => Boolean(id))),
    };
  });
}

/* ---- serialised store changes: each public mutator runs under the store lock ---- */
export function createTribute(...args: Parameters<typeof createTributeUnlocked>): ReturnType<typeof createTributeUnlocked> {
  return withStoreLock(() => createTributeUnlocked(...args), ['tribute-create']);
}

export function updateTribute(...args: Parameters<typeof updateTributeUnlocked>): ReturnType<typeof updateTributeUnlocked> {
  return withStoreLock(() => updateTributeUnlocked(...args), [tributeLock(args[0])]);
}

export function persistCeremonyMusicApply(...args: Parameters<typeof persistCeremonyMusicApplyUnlocked>): ReturnType<typeof persistCeremonyMusicApplyUnlocked> {
  return withStoreLock(() => persistCeremonyMusicApplyUnlocked(...args), [tributeLock(args[0].publicId)]);
}

export function persistGuidedAudioPending(...args: Parameters<typeof persistGuidedAudioPendingUnlocked>): ReturnType<typeof persistGuidedAudioPendingUnlocked> {
  return withStoreLock(() => persistGuidedAudioPendingUnlocked(...args), [tributeLock(args[0])]);
}

export function persistGuidedAudioApply(...args: Parameters<typeof persistGuidedAudioApplyUnlocked>): ReturnType<typeof persistGuidedAudioApplyUnlocked> {
  return withStoreLock(() => persistGuidedAudioApplyUnlocked(...args), [tributeLock(args[0].publicId)]);
}

export function updatePeopleConsent(...args: Parameters<typeof updatePeopleConsentUnlocked>): ReturnType<typeof updatePeopleConsentUnlocked> {
  return withStoreLock(() => updatePeopleConsentUnlocked(...args), [tributeLock(args[0])]);
}

export function upsertPeopleProfile(...args: Parameters<typeof upsertPeopleProfileUnlocked>): ReturnType<typeof upsertPeopleProfileUnlocked> {
  return withStoreLock(() => upsertPeopleProfileUnlocked(...args), [tributeLock(args[0])]);
}

export function addMemory(...args: Parameters<typeof addMemoryUnlocked>): ReturnType<typeof addMemoryUnlocked> {
  return withStoreLock(() => addMemoryUnlocked(...args), [tributeLock(args[0])]);
}

export function advanceIngestJobs(...args: Parameters<typeof advanceIngestJobsUnlocked>): ReturnType<typeof advanceIngestJobsUnlocked> {
  return withStoreLock(() => advanceIngestJobsUnlocked(...args), [tributeLock(args[0])]);
}

export function attachMemoryBytes(...args: Parameters<typeof attachMemoryBytesUnlocked>): ReturnType<typeof attachMemoryBytesUnlocked> {
  return withStoreLock(() => attachMemoryBytesUnlocked(...args), [tributeLock(args[0])]);
}

export function markMemoryRejected(...args: Parameters<typeof markMemoryRejectedUnlocked>): ReturnType<typeof markMemoryRejectedUnlocked> {
  return withStoreLock(() => markMemoryRejectedUnlocked(...args), [tributeLock(args[0])]);
}

export function saveTimeline(...args: Parameters<typeof saveTimelineUnlocked>): ReturnType<typeof saveTimelineUnlocked> {
  return withStoreLock(() => saveTimelineUnlocked(...args), [tributeLock(args[0])]);
}

export function undoTimeline(...args: Parameters<typeof undoTimelineUnlocked>): ReturnType<typeof undoTimelineUnlocked> {
  return withStoreLock(() => undoTimelineUnlocked(...args), [tributeLock(args[0])]);
}

export function removeMemory(...args: Parameters<typeof removeMemoryUnlocked>): ReturnType<typeof removeMemoryUnlocked> {
  return withStoreLock(() => removeMemoryUnlocked(...args), [tributeLock(args[0])]);
}

export function retryFailedMemory(...args: Parameters<typeof retryFailedMemoryUnlocked>): ReturnType<typeof retryFailedMemoryUnlocked> {
  return withStoreLock(() => retryFailedMemoryUnlocked(...args), [tributeLock(args[0])]);
}

export function advanceFirstFilm(...args: Parameters<typeof advanceFirstFilmUnlocked>): ReturnType<typeof advanceFirstFilmUnlocked> {
  return withStoreLock(() => advanceFirstFilmUnlocked(...args), [tributeLock(args[0])]);
}

export function fulfillLocalMemorialPack(...args: Parameters<typeof fulfillLocalMemorialPackUnlocked>): ReturnType<typeof fulfillLocalMemorialPackUnlocked> {
  return withStoreLock(() => fulfillLocalMemorialPackUnlocked(...args), [tributeLock(args[0])]);
}

export function createPendingCheckoutOrder(...args: Parameters<typeof createPendingCheckoutOrderUnlocked>): ReturnType<typeof createPendingCheckoutOrderUnlocked> {
  return withStoreLock(() => createPendingCheckoutOrderUnlocked(...args), [tributeLock(args[0].projectPublicId), 'orders']);
}

export function attachCheckoutSessionId(...args: Parameters<typeof attachCheckoutSessionIdUnlocked>): ReturnType<typeof attachCheckoutSessionIdUnlocked> {
  return withStoreLock(() => attachCheckoutSessionIdUnlocked(...args), ['orders']);
}

export function applyStripeCheckoutCommerce(...args: Parameters<typeof applyStripeCheckoutCommerceUnlocked>): ReturnType<typeof applyStripeCheckoutCommerceUnlocked> {
  return withStoreLock(() => applyStripeCheckoutCommerceUnlocked(...args));
}

export function seedEleanorFixture(...args: Parameters<typeof seedEleanorFixtureUnlocked>): ReturnType<typeof seedEleanorFixtureUnlocked> {
  return withStoreLock(() => seedEleanorFixtureUnlocked(...args));
}

export function persistContributorInvite(...args: Parameters<typeof persistContributorInviteUnlocked>): ReturnType<typeof persistContributorInviteUnlocked> {
  return withStoreLock(() => persistContributorInviteUnlocked(...args), [tributeLock(args[0])]);
}

export function setTributeCollectionStatus(...args: Parameters<typeof setTributeCollectionStatusUnlocked>): ReturnType<typeof setTributeCollectionStatusUnlocked> {
  return withStoreLock(() => setTributeCollectionStatusUnlocked(...args), [tributeLock(args[0])]);
}

export function revokeContributorInvite(...args: Parameters<typeof revokeContributorInviteUnlocked>): ReturnType<typeof revokeContributorInviteUnlocked> {
  return withStoreLock(() => revokeContributorInviteUnlocked(...args), [tributeLock(args[0])]);
}

export function incrementInviteUse(...args: Parameters<typeof incrementInviteUseUnlocked>): ReturnType<typeof incrementInviteUseUnlocked> {
  return withStoreLock(() => incrementInviteUseUnlocked(...args), [tributeLock(args[0])]);
}

export function createGuestSession(...args: Parameters<typeof createGuestSessionUnlocked>): ReturnType<typeof createGuestSessionUnlocked> {
  return withStoreLock(() => createGuestSessionUnlocked(...args), [tributeLock(args[0].tributePublicId), 'guestSessions']);
}

export function persistPrivateShare(...args: Parameters<typeof persistPrivateShareUnlocked>): ReturnType<typeof persistPrivateShareUnlocked> {
  return withStoreLock(() => persistPrivateShareUnlocked(...args), [tributeLock(args[0])]);
}

export function revokePrivateShare(...args: Parameters<typeof revokePrivateShareUnlocked>): ReturnType<typeof revokePrivateShareUnlocked> {
  return withStoreLock(() => revokePrivateShareUnlocked(...args), [tributeLock(args[0])]);
}

export function setMemoryReviewState(...args: Parameters<typeof setMemoryReviewStateUnlocked>): ReturnType<typeof setMemoryReviewStateUnlocked> {
  return withStoreLock(() => setMemoryReviewStateUnlocked(...args), [tributeLock(args[0])]);
}

export function replaceRenderJobs(...args: Parameters<typeof replaceRenderJobsUnlocked>): ReturnType<typeof replaceRenderJobsUnlocked> {
  return withStoreLock(() => replaceRenderJobsUnlocked(...args), [tributeLock(args[0])]);
}

export function updateCeremonyChecklist(...args: Parameters<typeof updateCeremonyChecklistUnlocked>): ReturnType<typeof updateCeremonyChecklistUnlocked> {
  return withStoreLock(() => updateCeremonyChecklistUnlocked(...args), [tributeLock(args[0])]);
}

export function addMember(...args: Parameters<typeof addMemberUnlocked>): ReturnType<typeof addMemberUnlocked> {
  return withStoreLock(() => addMemberUnlocked(...args), [tributeLock(args[0])]);
}

export function revokeMember(...args: Parameters<typeof revokeMemberUnlocked>): ReturnType<typeof revokeMemberUnlocked> {
  return withStoreLock(() => revokeMemberUnlocked(...args), [tributeLock(args[0])]);
}

export function requestLocalEnhancement(...args: Parameters<typeof requestLocalEnhancementUnlocked>): ReturnType<typeof requestLocalEnhancementUnlocked> {
  return withStoreLock(() => requestLocalEnhancementUnlocked(...args), [tributeLock(args[0])]);
}

export function advanceEnhancementOnce(...args: Parameters<typeof advanceEnhancementOnceUnlocked>): ReturnType<typeof advanceEnhancementOnceUnlocked> {
  return withStoreLock(() => advanceEnhancementOnceUnlocked(...args), [tributeLock(args[0])]);
}

export function applyEnhancementToFilm(...args: Parameters<typeof applyEnhancementToFilmUnlocked>): ReturnType<typeof applyEnhancementToFilmUnlocked> {
  return withStoreLock(() => applyEnhancementToFilmUnlocked(...args), [tributeLock(args[0])]);
}

export function revertEnhancementFromFilm(...args: Parameters<typeof revertEnhancementFromFilmUnlocked>): ReturnType<typeof revertEnhancementFromFilmUnlocked> {
  return withStoreLock(() => revertEnhancementFromFilmUnlocked(...args), [tributeLock(args[0])]);
}

export function rejectEnhancementRequest(...args: Parameters<typeof rejectEnhancementRequestUnlocked>): ReturnType<typeof rejectEnhancementRequestUnlocked> {
  return withStoreLock(() => rejectEnhancementRequestUnlocked(...args), [tributeLock(args[0])]);
}

export function deleteTribute(...args: Parameters<typeof deleteTributeUnlocked>): ReturnType<typeof deleteTributeUnlocked> {
  return withStoreLock(() => deleteTributeUnlocked(...args), [tributeLock(args[0]), 'guestSessions']);
}

export function persistCollaborationState(...args: Parameters<typeof persistCollaborationStateUnlocked>): ReturnType<typeof persistCollaborationStateUnlocked> {
  return withStoreLock(() => persistCollaborationStateUnlocked(...args), [tributeLock(args[0].publicId)]);
}

