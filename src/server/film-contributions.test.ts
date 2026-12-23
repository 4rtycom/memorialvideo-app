import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildTimelineFromTribute, filmCaptionForMemory } from './timeline';

const base = {
  publicId: 'mv_0123456789abcdef',
  displayName: 'Greet',
  bornLabel: '',
  rememberedLabel: '',
  themeKey: 'timeless',
  entitlement: null,
};
const mem = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: 'Garden in summer',
  imagePath: `/api/media/x/${id}`,
  ingestStatus: 'READY',
  contentType: 'image/jpeg',
  ...extra,
});

describe('film contents', () => {
  it('leaves out contributions the family has not added', () => {
    const timeline = buildTimelineFromTribute({
      ...base,
      memories: [
        mem('mem_owner_00000001'),
        mem('mem_guest_pending1', { source: 'contributor', reviewState: 'pending' }),
        mem('mem_guest_declined', { source: 'contributor', reviewState: 'declined' }),
        mem('mem_guest_accepted', { source: 'contributor', reviewState: 'accepted' }),
      ],
    })!;
    const ids = timeline.scenes.flatMap((s) => (s.type === 'image' || s.type === 'video' ? [s.asset.assetId] : []));
    expect(ids).toEqual(['mem_owner_00000001', 'mem_guest_accepted']);
  });

  it('never shows camera file names as captions and uses the tribute language for the chapter', () => {
    expect(filmCaptionForMemory({ title: 'IMG_4412' })).toBeUndefined();
    expect(filmCaptionForMemory({ title: 'PXL_20240101_120000' })).toBeUndefined();
    expect(filmCaptionForMemory({ title: 'WhatsApp Image 2024-01-01 at 12.00.00' })).toBeUndefined();
    expect(filmCaptionForMemory({ title: 'foto3', originalFilenameHint: 'foto3.jpg' })).toBeUndefined();
    expect(filmCaptionForMemory({ title: 'New memory' })).toBeUndefined();
    expect(filmCaptionForMemory({ title: 'Oma in de tuin' })).toBe('Oma in de tuin');
    const timeline = buildTimelineFromTribute({ ...base, locale: 'nl', memories: [mem('mem_owner_00000001')] })!;
    expect(timeline.scenes.find((s) => s.type === 'chapter')).toMatchObject({ title: 'Dierbare momenten' });
  });
});

describe('review changes the existing film', () => {
  let cwd: string;
  let dataRoot: string;
  beforeEach(() => {
    dataRoot = mkdtempSync(path.join(tmpdir(), 'mv-review-'));
    cwd = process.cwd();
    process.chdir(dataRoot);
    vi.resetModules();
    process.env.APP_ENV = 'local';
  });
  afterEach(() => {
    process.chdir(cwd);
    rmSync(dataRoot, { recursive: true, force: true });
    vi.resetModules();
  });

  it('adds an accepted contribution to the film and removes it again when kept aside', async () => {
    const store = await import('./store');
    const seeded = await store.seedEleanorFixture();
    if (!seeded.ok) throw new Error('seed failed');
    const id = seeded.tribute.publicId;
    const guest = await store.addMemory(id, { title: 'From Sophie', imagePath: '/fixtures/memory-a.png', alreadyReady: true, source: 'contributor' } as never);
    expect(guest).not.toBeNull();
    const inFilm = async () =>
      ((await store.getTribute(id))!.timeline!.scenes).some(
        (s) => (s.type === 'image' || s.type === 'video') && s.asset.assetId === guest!.id,
      );
    expect(await inFilm()).toBe(false);
    await store.setMemoryReviewState(id, guest!.id, 'accepted');
    expect(await inFilm()).toBe(true);
    await store.setMemoryReviewState(id, guest!.id, 'declined');
    expect(await inFilm()).toBe(false);
  });
});

describe('paid films', () => {
  let cwd: string;
  let dataRoot: string;
  beforeEach(() => {
    dataRoot = mkdtempSync(path.join(tmpdir(), 'mv-paid-'));
    cwd = process.cwd();
    process.chdir(dataRoot);
    vi.resetModules();
    process.env.APP_ENV = 'local';
  });
  afterEach(() => {
    process.chdir(cwd);
    rmSync(dataRoot, { recursive: true, force: true });
    vi.resetModules();
  });

  it('drops the preview watermark from a film arranged before the purchase', async () => {
    const store = await import('./store');
    const created = await store.createTribute({ displayName: 'Paid Person' });
    for (const n of [1, 2, 3, 4]) {
      await store.addMemory(created.publicId, { title: `Moment ${n}`, imagePath: '/fixtures/memory-a.png', alreadyReady: true } as never);
    }
    for (let i = 0; i < 6; i += 1) {
      const step = await store.advanceFirstFilm(created.publicId);
      if (!step.ok || step.stage === 'ready_to_review') break;
    }
    expect((await store.getTribute(created.publicId))!.timeline!.watermark).toBe(true);
    const paid = await store.fulfillLocalMemorialPack(created.publicId);
    expect(paid.ok).toBe(true);
    expect((await store.getTribute(created.publicId))!.timeline!.watermark).toBe(false);
  });
});
