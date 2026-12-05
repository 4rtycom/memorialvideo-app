import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FPS, parseTimelineContract, VIDEO_MAX_FRAMES } from '@memorialvideo/contracts';

function timelineForSeconds(seconds: number) {
  const totalFrames = Math.round(seconds * DEFAULT_FPS);
  const scenes: Array<Record<string, unknown>> = [
    {
      id: 'intro',
      type: 'intro',
      durationFrames: 90,
      displayName: 'Intro',
      transitionIn: 'fade',
      transitionOut: 'fade',
    },
  ];
  let remaining = Math.max(0, totalFrames - 90);
  let index = 0;
  while (remaining > 0) {
    const durationFrames = Math.min(VIDEO_MAX_FRAMES, remaining);
    scenes.push({
      id: `vid-${index}`,
      type: 'video',
      durationFrames,
      transitionIn: 'fade',
      transitionOut: 'fade',
      asset: {
        assetId: `asset-${index}`,
        src: `/fixtures/memory-${(index % 3) + 1}.png`,
      },
    });
    remaining -= durationFrames;
    index += 1;
  }
  return parseTimelineContract({
    schemaVersion: 1,
    fps: DEFAULT_FPS,
    width: 1920,
    height: 1080,
    seed: 7,
    locale: 'en',
    themeKey: 'timeless',
    styleManifestVersion: 1,
    watermark: false,
    displayName: 'Duration Fixture',
    scenes,
  });
}

describe('pack-duration-local', () => {
  let cwd: string;
  let dataRoot: string;

  beforeEach(() => {
    dataRoot = mkdtempSync(path.join(tmpdir(), 'mv-pack-dur-'));
    cwd = process.cwd();
    process.chdir(dataRoot);
    vi.resetModules();
    process.env.APP_ENV = 'local';
    process.env.NEXT_PUBLIC_APP_URL = 'http://127.0.0.1:3002';
  });

  afterEach(() => {
    process.chdir(cwd);
    rmSync(dataRoot, { recursive: true, force: true });
    vi.resetModules();
  });

  it('keeps the single product for a film over 10 minutes and maps a legacy selection onto it', async () => {
    const store = await import('./store');
    const pack = await import('./pack-duration-local');
    const created = await store.createTribute({ displayName: 'Duration Person' });
    await store.updateTribute(created.publicId, {
      selectedConsumerPackId: 'memorial-tribute' as never,
    });
    const saved = await store.saveTimeline(created.publicId, timelineForSeconds(10 * 60 + 15), {
      expectedVersion: 0,
    });
    expect(saved.ok).toBe(true);

    const synced = await pack.syncConsumerPackForFilmDuration(created.publicId);
    expect(synced?.view.recommendation.selectedPlanId).toBe('life-story');
    expect(synced?.view.recommendation.reason).toBe('within_allowance');
    expect(synced?.view.recommendation.autoUpgraded).toBe(false);
    expect(synced?.view.plans).toHaveLength(1);
    expect(synced?.tribute.selectedConsumerPackId).toBe('life-story');
  });

  it('blocks a film over 30 minutes from purchase, locally and via Stripe checkout', async () => {
    const store = await import('./store');
    const pack = await import('./pack-duration-local');
    const { defaultMusicDirectorPlan } = await import('@memorialvideo/domain');
    const created = await store.createTribute({ displayName: 'Long Film Person' });
    // The photo film itself is capped at 30 minutes by the timeline contract;
    // songs played in full can still push the service past it.
    const saved = await store.saveTimeline(created.publicId, timelineForSeconds(10 * 60), {
      expectedVersion: 0,
    });
    expect(saved.ok).toBe(true);
    const plan = defaultMusicDirectorPlan();
    for (const slot of plan.slots) {
      slot.song = {
        title: `${slot.label} song`,
        artist: 'Family',
        linkUrl: null,
        linkPlatform: null,
        catalogTrackKey: null,
        durationMs: 5 * 60_000 + 30_000,
        notes: '',
      };
      slot.sourceState = 'song_identified';
    }
    await store.updateTribute(created.publicId, { musicDirectorPlan: plan });

    const synced = await pack.syncConsumerPackForFilmDuration(created.publicId);
    expect(synced?.view.recommendation.selectedPlanId).toBe('life-story');
    expect(synced?.view.recommendation.reason).toBe('over_allowance');
    expect(synced?.view.recommendation.exceedsTopTierAllowance).toBe(true);
    expect(synced?.view.recommendation.checkoutBlock).toBe('film_too_long');
    expect(synced?.tribute.selectedConsumerPackId).toBe('life-story');

    const localFulfill = await import('../app/api/checkout/local-fulfill/route');
    const blocked = await localFulfill.POST(
      new Request('http://127.0.0.1:3002/api/checkout/local-fulfill', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectPublicId: created.publicId }),
      }),
    );
    expect(blocked.status).toBe(409);
    expect(((await blocked.json()) as { error?: string }).error).toBe('film_too_long');
    expect((await store.getTribute(created.publicId))?.entitlement).toBeNull();

    // Stripe path: configured, but the long film is refused before any session is made.
    process.env.STRIPE_SECRET_KEY = 'sk_test_mock_long_film_key';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_mock_long_film_secret';
    process.env.STRIPE_PRICE_ID = 'price_mock_single_product';
    process.env.APP_ENV = 'preview';
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      vi.resetModules();
      const checkout = await import('../app/api/checkout/route');
      const response = await checkout.POST(
        new Request('https://example.com/api/checkout', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            orderId: 'ord_long_film_0001',
            packageKey: 'ceremony',
            projectPublicId: created.publicId,
            successUrl: 'https://example.com/share?checkout=success',
            cancelUrl: 'https://example.com/share?checkout=cancel',
          }),
        }),
      );
      expect(response.status).toBe(409);
      expect(((await response.json()) as { error?: string }).error).toBe('film_too_long');
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      delete process.env.STRIPE_SECRET_KEY;
      delete process.env.STRIPE_WEBHOOK_SECRET;
      delete process.env.STRIPE_PRICE_ID;
      process.env.APP_ENV = 'local';
    }
  });

  it('projects length from the six service songs while keeping the single product', async () => {
    const store = await import('./store');
    const pack = await import('./pack-duration-local');
    const { defaultMusicDirectorPlan, withInferredSourceStates } = await import(
      '@memorialvideo/domain'
    );
    const created = await store.createTribute({ displayName: 'Six Songs Person' });
    const saved = await store.saveTimeline(created.publicId, timelineForSeconds(3 * 60), {
      expectedVersion: 0,
    });
    expect(saved.ok).toBe(true);

    const plan = withInferredSourceStates(defaultMusicDirectorPlan());
    for (const slot of plan.slots) {
      slot.song = {
        title: `${slot.label} song`,
        artist: 'Family',
        linkUrl: null,
        linkPlatform: null,
        catalogTrackKey: null,
        durationMs: null,
        notes: '',
      };
      slot.sourceState = 'song_identified';
    }
    await store.updateTribute(created.publicId, { musicDirectorPlan: plan });

    const synced = await pack.syncConsumerPackForFilmDuration(created.publicId);
    expect(synced?.view.projection.drivingSource).toBe('music');
    expect(synced?.view.projection.songCount).toBe(6);
    expect(synced?.view.projection.projectedDurationSeconds).toBeGreaterThan(20 * 60);
    expect(synced?.view.recommendation.selectedPlanId).toBe('life-story');
    expect(synced?.view.recommendation.reason).toBe('within_allowance');
    expect(synced?.tribute.selectedConsumerPackId).toBe('life-story');
  });
});
