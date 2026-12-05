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

  async function filmWithSong(photos: number) {
    const store = await import('./store');
    const music = await import('./music-director-local');
    const { defaultMusicDirectorPlan } = await import('@memorialvideo/domain');
    const created = await store.createTribute({ displayName: 'Eleanor' });
    await store.saveTimeline(created.publicId, photoFilm(photos), { expectedVersion: 0 });
    const song = await store.addMemory(created.publicId, {
      title: 'Song',
      filename: 'song.mp3',
      contentType: 'audio/mpeg',
      rightsConfirmed: true,
      purpose: 'song',
      alreadyReady: true,
    });
    const plan = defaultMusicDirectorPlan();
    const barMs = (4 * 60_000) / 80;
    plan.slots[1]!.song = {
      ...plan.slots[1]!.song,
      title: 'Song',
      durationMs: 180_000,
      audioAssetId: song!.id,
      beatGrid: { version: 1, bpm: 80, barsMs: Array.from({ length: 60 }, (_, i) => Math.round(i * barMs)), confidence: 0.7 },
    };
    const result = await music.putFamilySongsInFilm(created.publicId, plan);
    expect(result.ok).toBe(true);
    return { store, publicId: created.publicId, barMs };
  }

  function onBeatShare(timeline: { scenes: Array<{ durationFrames: number }> }, barMs: number) {
    let ms = 0;
    let onBeat = 0;
    for (const scene of timeline.scenes.slice(0, -1)) {
      ms += (scene.durationFrames * 1000) / 30;
      const offset = ms % barMs;
      if (Math.min(offset, barMs - offset) <= 1000 / 30 + 1) onBeat += 1;
    }
    return onBeat / (timeline.scenes.length - 1);
  }

  it('cuts the film to the music again after a photo is removed, without being asked', async () => {
    const { store, publicId, barMs } = await filmWithSong(30);
    const before = (await store.getTribute(publicId))!;
    const imagesBefore = before.timeline!.scenes.filter((scene) => scene.type === 'image');
    const removedAsset = (imagesBefore[3] as { asset: { assetId: string } }).asset.assetId;
    const memory = await store.addMemory(publicId, { title: 'p', alreadyReady: true });
    expect(memory).toBeTruthy();
    // Remove one photo straight from the film.
    const without = parseTimelineContract({
      ...before.timeline!,
      scenes: before.timeline!.scenes.filter(
        (scene) => !(scene.type === 'image' && scene.asset.assetId === removedAsset),
      ),
    });
    const saved = await store.saveTimeline(publicId, without, { expectedVersion: before.timelineVersion });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    // The returned film is already synced: lengths changed to fill the music again.
    const after = (await store.getTribute(publicId))!;
    expect(saved.tribute.timeline).toEqual(after.timeline);
    const lengthsAfter = after.timeline!.scenes.map((scene) => scene.durationFrames);
    const lengthsUnsynced = without.scenes.map((scene) => scene.durationFrames);
    expect(lengthsAfter).not.toEqual(lengthsUnsynced);
    expect(onBeatShare(after.timeline!, barMs)).toBeGreaterThan(0.9);
    const musicFrames = after.timeline!.audio!.tracks.find((t) => t.kind === 'music')!.clips[0]!.durationFrames;
    const filmFrames = after.timeline!.scenes.reduce((sum, scene) => sum + scene.durationFrames, 0);
    expect(Math.abs(filmFrames - musicFrames)).toBeLessThan(30 * 9);
  });

  it('cuts the film again after photos are reordered', async () => {
    const { store, publicId, barMs } = await filmWithSong(12);
    const before = (await store.getTribute(publicId))!;
    const scenes = [...before.timeline!.scenes];
    // Swap a photo with a different length into another place, and lengthen one by hand.
    const [moved] = scenes.splice(2, 1);
    scenes.splice(8, 0, { ...moved!, durationFrames: 200 });
    const reordered = parseTimelineContract({ ...before.timeline!, scenes });
    const saved = await store.saveTimeline(publicId, reordered, { expectedVersion: before.timelineVersion });
    expect(saved.ok).toBe(true);
    const after = (await store.getTribute(publicId))!;
    expect(after.timeline!.scenes.map((scene) => scene.id)).toEqual(scenes.map((scene) => scene.id));
    expect(onBeatShare(after.timeline!, barMs)).toBeGreaterThan(0.9);
  });

  it('leaves a length the family set by hand alone', async () => {
    const { store, publicId } = await filmWithSong(12);
    const before = (await store.getTribute(publicId))!;
    const scenes = before.timeline!.scenes.map((scene, index) =>
      index === 4 ? { ...scene, durationFrames: scene.durationFrames + 15 } : scene,
    );
    const saved = await store.saveTimeline(publicId, parseTimelineContract({ ...before.timeline!, scenes }), {
      expectedVersion: before.timelineVersion,
    });
    expect(saved.ok).toBe(true);
    const after = (await store.getTribute(publicId))!;
    expect(after.timeline!.scenes[4]!.durationFrames).toBe(scenes[4]!.durationFrames);
  });

  it('does not touch a film without family songs', async () => {
    const store = await import('./store');
    const created = await store.createTribute({ displayName: 'Plain' });
    await store.saveTimeline(created.publicId, photoFilm(8), { expectedVersion: 0 });
    const before = (await store.getTribute(created.publicId))!;
    const scenes = before.timeline!.scenes.filter((_, index) => index !== 3);
    await store.saveTimeline(created.publicId, parseTimelineContract({ ...before.timeline!, scenes }), {
      expectedVersion: before.timelineVersion,
    });
    const after = (await store.getTribute(created.publicId))!;
    expect(after.timeline!.scenes.map((scene) => scene.durationFrames)).toEqual(scenes.map((scene) => scene.durationFrames));
  });

  it('does not shorten a video clip again on every sync', async () => {
    const { withNaturalVideoLengths } = await import('./family-film-sync');
    const film = parseTimelineContract({
      ...photoFilm(2),
      scenes: [
        ...photoFilm(2).scenes.slice(0, 2),
        { id: 'vid', type: 'video', durationFrames: 210, asset: { assetId: 'v1', src: '/x.mp4', durationFrames: 300 } },
        ...photoFilm(2).scenes.slice(2),
      ],
    });
    const restored = withNaturalVideoLengths(film, []);
    expect(restored.scenes.find((scene) => scene.id === 'vid')!.durationFrames).toBe(300);
  });
});
