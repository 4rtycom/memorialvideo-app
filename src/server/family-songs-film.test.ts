import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseTimelineContract } from '@memorialvideo/contracts';

function photoFilm(photos: number) {
  const scenes: Array<Record<string, unknown>> = [
    { id: 'intro', type: 'intro', durationFrames: 90, displayName: 'Eleanor' },
  ];
  for (let i = 0; i < photos; i += 1) {
    scenes.push({
      id: `img-${i}`,
      type: 'image',
      durationFrames: 120,
      asset: { assetId: `asset-${i}`, src: `/fixtures/memory-${(i % 3) + 1}.png` },
    });
  }
  scenes.push({ id: 'outro', type: 'outro', durationFrames: 90, closingLine: 'Forever loved' });
  return parseTimelineContract({
    schemaVersion: 1,
    fps: 30,
    width: 1920,
    height: 1080,
    seed: 3,
    locale: 'nl',
    themeKey: 'timeless',
    watermark: false,
    displayName: 'Eleanor',
    scenes,
  });
}

describe('family songs in the film', () => {
  let cwd: string;
  let dataRoot: string;

  beforeEach(() => {
    dataRoot = mkdtempSync(path.join(tmpdir(), 'mv-family-songs-'));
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

  it('puts uploaded songs under the film on the beat and keeps song files out of the memories', async () => {
    const store = await import('./store');
    const music = await import('./music-director-local');
    const { defaultMusicDirectorPlan } = await import('@memorialvideo/domain');
    const created = await store.createTribute({ displayName: 'Eleanor' });
    const saved = await store.saveTimeline(created.publicId, photoFilm(40), { expectedVersion: 0 });
    expect(saved.ok).toBe(true);

    const song = await store.addMemory(created.publicId, {
      title: 'Hallelujah',
      filename: 'hallelujah.mp3',
      contentType: 'audio/mpeg',
      rightsConfirmed: true,
      purpose: 'song',
      alreadyReady: true,
    });
    expect(song?.purpose).toBe('song');
    const tribute = (await store.getTribute(created.publicId))!;
    expect(store.memoryCount(tribute)).toBe(0);

    const plan = defaultMusicDirectorPlan();
    const barMs = (4 * 60_000) / 72;
    plan.slots[1]!.song = {
      ...plan.slots[1]!.song,
      title: 'Hallelujah',
      artist: 'Jeff Buckley',
      durationMs: 240_000,
      audioAssetId: song!.id,
      beatGrid: {
        version: 1,
        bpm: 72,
        barsMs: Array.from({ length: 70 }, (_, i) => Math.round(i * barMs)),
        confidence: 0.6,
      },
    };

    const result = await music.putFamilySongsInFilm(created.publicId, plan);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.songCount).toBe(1);
    expect(result.report.cutsOnBeat / result.report.cuts).toBeGreaterThan(0.9);

    const after = (await store.getTribute(created.publicId))!;
    const track = after.timeline!.audio!.tracks.find((t) => t.kind === 'music')!;
    expect(track.clips[0]!.src).toBe(`/api/media/${created.publicId}/${song!.id}`);
    expect(after.musicDirectorPlan?.slots[1]?.sourceState).toBe('family_upload');
    expect(after.timelineVersion).toBeGreaterThan(1);
  });

  it('refuses when no song file was uploaded', async () => {
    const store = await import('./store');
    const music = await import('./music-director-local');
    const { defaultMusicDirectorPlan } = await import('@memorialvideo/domain');
    const created = await store.createTribute({ displayName: 'Eleanor' });
    await store.saveTimeline(created.publicId, photoFilm(10), { expectedVersion: 0 });
    const result = await music.putFamilySongsInFilm(created.publicId, defaultMusicDirectorPlan());
    expect(result).toMatchObject({ ok: false, error: 'no_uploaded_songs' });
  });

  it('ignores a file that is not a song upload of this family', async () => {
    const store = await import('./store');
    const music = await import('./music-director-local');
    const { defaultMusicDirectorPlan } = await import('@memorialvideo/domain');
    const created = await store.createTribute({ displayName: 'Eleanor' });
    await store.saveTimeline(created.publicId, photoFilm(10), { expectedVersion: 0 });
    const photo = await store.addMemory(created.publicId, { title: 'Photo', alreadyReady: true });
    const plan = defaultMusicDirectorPlan();
    plan.slots[0]!.song = { ...plan.slots[0]!.song, title: 'X', durationMs: 60_000, audioAssetId: photo!.id };
    const result = await music.putFamilySongsInFilm(created.publicId, plan);
    expect(result).toMatchObject({ ok: false, error: 'no_uploaded_songs' });
  });
});
