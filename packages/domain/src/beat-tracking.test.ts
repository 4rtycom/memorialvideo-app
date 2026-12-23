import { describe, expect, it } from 'vitest';

import { analyzeBeats, isPlausibleBarGrid } from './beat-tracking';

const RATE = 22_050;

/** Deterministic noise so tests never flake. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296 - 0.5;
  };
}

/** Percussive track: decaying noise bursts on every beat, louder on beat 1 of each bar. */
function clickTrack(bpm: number, seconds: number, startMs = 0, seed = 1): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  const noise = rng(seed);
  const beatSamples = (60 / bpm) * RATE;
  const start = Math.round((startMs / 1000) * RATE);
  for (let b = 0; start + b * beatSamples < out.length; b += 1) {
    const at = Math.round(start + b * beatSamples);
    const gain = b % 4 === 0 ? 1 : 0.45;
    for (let i = 0; i < 1500 && at + i < out.length; i += 1) {
      out[at + i] += gain * noise() * Math.exp(-i / 300);
    }
  }
  for (let i = 0; i < out.length; i += 1) out[i] += 0.01 * noise();
  return out;
}

/** Soft ballad: piano-like tones (fast attack, slow decay) on each beat, chord change each bar. */
function balladTrack(bpm: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  const beatSamples = (60 / bpm) * RATE;
  const notes = [220, 277.18, 329.63, 246.94];
  for (let b = 0; b * beatSamples < out.length; b += 1) {
    const at = Math.round(b * beatSamples);
    const freq = notes[Math.floor(b / 4) % notes.length]! * (b % 4 === 0 ? 1 : 1.5);
    const gain = b % 4 === 0 ? 0.8 : 0.4;
    for (let i = 0; i < beatSamples * 1.5 && at + i < out.length; i += 1) {
      const env = Math.min(1, i / 60) * Math.exp(-i / (RATE * 0.6));
      out[at + i] += gain * env * Math.sin((2 * Math.PI * freq * i) / RATE);
    }
  }
  return out;
}

function medianGap(values: number[]): number {
  const gaps = values.slice(1).map((v, i) => v - values[i]!).sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)]!;
}

describe('beat and bar analysis', () => {
  it('finds 120 BPM and bars of two seconds on a percussive track', () => {
    const analysis = analyzeBeats(clickTrack(120, 40, 250), RATE);
    expect(analysis.bpm).toBeGreaterThan(117);
    expect(analysis.bpm).toBeLessThan(123);
    expect(Math.abs(medianGap(analysis.barsMs) - 2000)).toBeLessThan(80);
    // Bars start on the accented beat: 250 ms + n * 2000 ms.
    const downbeat = analysis.barsMs.find((ms) => ms > 4000)!;
    const offset = ((downbeat - 250) % 2000 + 2000) % 2000;
    expect(Math.min(offset, 2000 - offset)).toBeLessThan(80);
    expect(isPlausibleBarGrid(analysis)).toBe(true);
  });

  it('finds a slow ballad tempo (72 BPM)', () => {
    const analysis = analyzeBeats(balladTrack(72, 60), RATE);
    expect(analysis.bpm).toBeGreaterThan(69);
    expect(analysis.bpm).toBeLessThan(75);
    expect(Math.abs(medianGap(analysis.barsMs) - (4 * 60_000) / 72)).toBeLessThan(150);
  });

  it.each([60, 84, 96, 108])('finds %i BPM on a ballad', (bpm) => {
    const analysis = analyzeBeats(balladTrack(bpm, 60), RATE);
    expect(Math.abs(analysis.bpm - bpm)).toBeLessThan(bpm * 0.03);
  });

  it('analyses an eight-minute song quickly', () => {
    const started = Date.now();
    const analysis = analyzeBeats(clickTrack(76, 480, 0, 3), RATE);
    expect(Date.now() - started).toBeLessThan(4000);
    expect(analysis.barsMs.length).toBeGreaterThan(140);
  });

  it('handles a fast track (150 BPM)', () => {
    const analysis = analyzeBeats(clickTrack(150, 30, 0, 7), RATE);
    expect(analysis.bpm).toBeGreaterThan(146);
    expect(analysis.bpm).toBeLessThan(154);
  });

  it('rejects implausible grids sent from a browser', () => {
    expect(isPlausibleBarGrid({ bpm: 400, barsMs: [0, 100], durationMs: 1000 })).toBe(false);
    expect(isPlausibleBarGrid({ bpm: 120, barsMs: [0, 2000, 1000], durationMs: 9000 })).toBe(false);
    expect(isPlausibleBarGrid({ bpm: 120, barsMs: [0, 2000, 4000], durationMs: 9000 })).toBe(true);
  });

  it('returns an empty grid for silence instead of inventing bars', () => {
    const analysis = analyzeBeats(new Float32Array(RATE * 5), RATE);
    expect(analysis.confidence).toBeLessThan(0.2);
  });
});
