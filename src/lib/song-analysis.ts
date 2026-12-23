'use client';

import { analyzeBeats, isPlausibleBarGrid } from '@memorialvideo/domain/client';
import type { SongBeatGrid } from '@memorialvideo/contracts';

const ANALYSIS_RATE = 22_050;
const MAX_SONG_MS = 20 * 60_000;

export type SongFileAnalysis = {
  durationMs: number;
  beatGrid: SongBeatGrid | null;
};

/**
 * Decode an uploaded song in the browser, measure its length and find its
 * bars. The bytes never leave the device for this step.
 */
export async function analyzeSongFile(file: File): Promise<SongFileAnalysis> {
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error('no_audio_support');
  const context = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('unreadable_audio');
  } finally {
    void context.close().catch(() => undefined);
  }
  const durationMs = Math.round(decoded.duration * 1000);
  if (!(durationMs > 1000) || durationMs > MAX_SONG_MS) throw new Error('song_length');

  // Mono at 22.05 kHz is plenty for finding the beat.
  const frames = Math.ceil(decoded.duration * ANALYSIS_RATE);
  const offline = new OfflineAudioContext(1, frames, ANALYSIS_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  // Let the page paint before the heavier analysis.
  await new Promise((resolve) => setTimeout(resolve, 0));
  const analysis = analyzeBeats(rendered.getChannelData(0), ANALYSIS_RATE);
  const beatGrid =
    analysis.confidence >= 0.08 && isPlausibleBarGrid(analysis)
      ? {
          version: 1 as const,
          bpm: analysis.bpm,
          barsMs: analysis.barsMs,
          confidence: analysis.confidence,
        }
      : null;
  return { durationMs, beatGrid };
}
