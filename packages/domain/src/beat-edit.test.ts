import { describe, expect, it } from 'vitest';
import { parseTimelineContract, type TimelineContract } from '@memorialvideo/contracts';

import { beatSyncTimeline, buildCutGrid, type FilmSong } from './beat-edit';

function film(images: number, videos: number[] = []): TimelineContract {
  const scenes: unknown[] = [
    { id: 'intro', type: 'intro', displayName: 'Eleanor', durationFrames: 90 },
    { id: 'ch1', type: 'chapter', title: 'Childhood', durationFrames: 75 },
  ];
  for (let i = 0; i < images; i += 1) {
    scenes.push({
      id: `img${i}`,
      type: 'image',
      durationFrames: 120,
      asset: { assetId: `mem_${String(i).padStart(16, '0')}`, src: `/api/media/mv_0000000000000000/mem_${i}` },
    });
  }
  for (const [i, frames] of videos.entries()) {
    scenes.push({
      id: `vid${i}`,
      type: 'video',
      durationFrames: frames,
      asset: { assetId: `mem_v${String(i).padStart(15, '0')}`, src: `/api/media/mv_0000000000000000/mem_v${i}` },
    });
  }
  scenes.push({ id: 'outro', type: 'outro', closingLine: 'Forever loved', durationFrames: 90 });
  return parseTimelineContract({
    schemaVersion: 1,
    fps: 30,
    width: 1920,
    height: 1080,
    seed: 1,
    locale: 'nl',
    themeKey: 'timeless',
    watermark: false,
    displayName: 'Eleanor',
    scenes,
  });
}

function song(id: string, durationMs: number, bpm: number | null): FilmSong {
  const barMs = bpm ? (4 * 60_000) / bpm : 0;
  return {
    id,
    src: `/api/media/mv_0000000000000000/mem_song_${id}`,
    assetId: `mem_song${id.padEnd(12, '0')}`,
    durationMs,
    barsMs: bpm ? Array.from({ length: Math.floor(durationMs / barMs) }, (_, i) => Math.round(i * barMs)) : null,
  };
}

function cutTimesMs(timeline: TimelineContract): number[] {
  const out: number[] = [];
  let frames = 0;
  for (const scene of timeline.scenes) {
    frames += scene.durationFrames;
    out.push((frames * 1000) / 30);
  }
  return out;
}

describe('beat-synced edit', () => {
  it('lays two songs end to end and cuts photos on their bars', () => {
    const songs = [song('memories', 180_000, 72), song('song2', 150_000, 96)];
    const { timeline, report } = beatSyncTimeline(film(60), songs, { declaredAt: '2026-12-04T17:00:00.000Z' });
    const { gridMs } = buildCutGrid(songs);
    const cuts = cutTimesMs(timeline).slice(0, -1);
    const onGrid = cuts.filter((ms) => gridMs.some((g) => Math.abs(g - ms) <= 1000 / 30 + 1));
    expect(onGrid.length / cuts.length).toBeGreaterThan(0.9);
    expect(report.cutsOnBeat / report.cuts).toBeGreaterThan(0.9);

    const music = timeline.audio?.tracks.find((t) => t.kind === 'music');
    expect(music?.clips.map((c) => c.startFrame)).toEqual([0, 5400]);
    expect(music?.rights?.source).toBe('user_uploaded_commercial');
    expect(timeline.audio?.beatAwareEditing.available).toBe(true);
    // The film ends with the music (within one bar).
    expect(Math.abs(report.filmFrames - report.musicFrames)).toBeLessThan(110);
    expect(() => parseTimelineContract(timeline)).not.toThrow();
  });

  it('keeps every photo between 2 and 8 seconds', () => {
    for (const images of [5, 40, 200]) {
      const { timeline } = beatSyncTimeline(film(images), [song('memories', 240_000, 84)]);
      for (const scene of timeline.scenes.filter((s) => s.type === 'image')) {
        expect(scene.durationFrames).toBeGreaterThanOrEqual(60);
        expect(scene.durationFrames).toBeLessThanOrEqual(240);
      }
    }
  });

  it('fades the music out when there are too few photos for the songs', () => {
    const { timeline, report } = beatSyncTimeline(film(4), [song('memories', 300_000, 70)]);
    expect(report.musicTrimmed).toBe(true);
    const clip = timeline.audio!.tracks.find((t) => t.kind === 'music')!.clips[0]!;
    expect(clip.durationFrames).toBe(report.filmFrames);
    expect(clip.fadeOutFrames).toBeGreaterThanOrEqual(60);
  });

  it('reports when the photos outlast the music', () => {
    const { report } = beatSyncTimeline(film(150), [song('memories', 120_000, 100)]);
    expect(report.musicEndsEarly).toBe(true);
  });

  it('shortens videos to end on a bar, never stretches them', () => {
    const { timeline } = beatSyncTimeline(film(10, [200]), [song('memories', 200_000, 90)]);
    const video = timeline.scenes.find((s) => s.type === 'video')!;
    expect(video.durationFrames).toBeLessThanOrEqual(200);
    expect(video.durationFrames).toBeGreaterThanOrEqual(150);
  });

  it('falls back to a steady four-second grid without bar analysis', () => {
    const { report } = beatSyncTimeline(film(30), [song('memories', 150_000, null)]);
    expect(report.cutsOnBeat / report.cuts).toBeGreaterThan(0.8);
  });

  it('keeps speech and narration tracks', () => {
    const base = film(10);
    const withSpeech = parseTimelineContract({
      ...base,
      audio: {
        schemaVersion: 1,
        tracks: [{ id: 'trk_speech', kind: 'speech', licensed: true, clips: [] }],
      },
    });
    const { timeline } = beatSyncTimeline(withSpeech, [song('memories', 60_000, 80)]);
    expect(timeline.audio!.tracks.map((t) => t.kind).sort()).toEqual(['music', 'speech']);
  });
});
