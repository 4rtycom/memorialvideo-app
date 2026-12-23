/**
 * Beat and bar analysis for a song (pure TypeScript, no dependencies).
 *
 * Runs in the browser when a family uploads a song, and in tests. Method after
 * D. Ellis, "Beat Tracking by Dynamic Programming" (2007):
 *   1. onset strength envelope (rectified rise in band-limited log energy),
 *   2. tempo from the autocorrelation of that envelope, weighted towards ~120 BPM,
 *   3. beat times by dynamic programming (onsets vs. steady tempo),
 *   4. bars: groups of four beats, phase chosen where the accents fall.
 * Output is compact: tempo plus bar start times, which is what the editor needs.
 */

export const BEAT_ANALYSIS_VERSION = 1 as const;

/** Envelope hop: ~23 ms at 22.05 kHz. */
const HOP = 512;
const FRAME = 1024;
const MIN_BPM = 50;
const MAX_BPM = 180;
const PRIOR_BPM = 120;
const PRIOR_WIDTH_OCTAVES = 1.0;
const TIGHTNESS = 120;

export type BeatAnalysis = {
  version: typeof BEAT_ANALYSIS_VERSION;
  bpm: number;
  /** Start time of each 4-beat bar, in milliseconds, ascending. */
  barsMs: number[];
  /** 0..1: how clearly the music carries a pulse. Low for free-flowing pieces. */
  confidence: number;
  durationMs: number;
};

/** Onset strength envelope: half-wave rectified rise in log energy of a pre-emphasised signal. */
export function onsetEnvelope(samples: Float32Array, sampleRate: number): { env: Float32Array; frameRate: number } {
  const frames = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1);
  const logEnergy = new Float32Array(frames);
  let prevSample = 0;
  // Pre-emphasis (first difference) brings out attacks over sustained tones.
  const emphasised = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i]!;
    emphasised[i] = s - 0.97 * prevSample;
    prevSample = s;
  }
  for (let f = 0; f < frames; f += 1) {
    const start = f * HOP;
    let sum = 0;
    for (let i = 0; i < FRAME; i += 1) {
      const v = emphasised[start + i]!;
      sum += v * v;
    }
    logEnergy[f] = Math.log(1e-10 + sum / FRAME);
  }
  const env = new Float32Array(frames);
  for (let f = 1; f < frames; f += 1) {
    const rise = logEnergy[f]! - logEnergy[f - 1]!;
    env[f] = rise > 0 ? rise : 0;
  }
  // Remove slow drift (local mean over ~1 s) and normalise.
  const frameRate = sampleRate / HOP;
  const win = Math.max(1, Math.round(frameRate / 2));
  const out = new Float32Array(frames);
  let running = 0;
  for (let f = 0; f < frames; f += 1) {
    running += env[f]!;
    if (f > 2 * win) running -= env[f - 2 * win - 1]!;
    const count = Math.min(f + 1, 2 * win + 1);
    const centre = f - win;
    if (centre >= 0) {
      const v = env[centre]! - running / count;
      out[centre] = v > 0 ? v : 0;
    }
  }
  let sd = 0;
  for (let f = 0; f < frames; f += 1) sd += out[f]! * out[f]!;
  sd = Math.sqrt(sd / Math.max(1, frames)) || 1;
  for (let f = 0; f < frames; f += 1) out[f] = out[f]! / sd;
  return { env: out, frameRate };
}

/** Tempo (BPM) and its strength from the envelope autocorrelation. */
export function estimateTempo(rawEnv: Float32Array, frameRate: number): { bpm: number; strength: number } {
  // Spread each onset over neighbouring frames so periods that fall between
  // two frames (e.g. 21.5) still line up in the autocorrelation.
  const env = new Float32Array(rawEnv.length);
  for (let i = 0; i < rawEnv.length; i += 1) {
    env[i] =
      rawEnv[i]! +
      0.6 * ((rawEnv[i - 1] ?? 0) + (rawEnv[i + 1] ?? 0)) +
      0.2 * ((rawEnv[i - 2] ?? 0) + (rawEnv[i + 2] ?? 0));
  }
  const minLag = Math.max(1, Math.floor((60 / MAX_BPM) * frameRate));
  const maxLag = Math.min(env.length - 1, Math.ceil((60 / MIN_BPM) * frameRate));
  if (maxLag <= minLag) return { bpm: PRIOR_BPM, strength: 0 };
  let energy = 0;
  for (let i = 0; i < env.length; i += 1) energy += env[i]! * env[i]!;
  let bestLag = minLag;
  let bestScore = -Infinity;
  let bestRaw = 0;
  const raw = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1 && lag < env.length; lag += 1) {
    let sum = 0;
    for (let i = lag; i < env.length; i += 1) sum += env[i]! * env[i - lag]!;
    raw[lag] = sum / (env.length - lag);
  }
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    const bpm = (60 * frameRate) / lag;
    const octaves = Math.log2(bpm / PRIOR_BPM) / PRIOR_WIDTH_OCTAVES;
    const weight = Math.exp(-0.5 * octaves * octaves);
    const score = weight * raw[lag]!;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
      bestRaw = raw[lag]!;
    }
  }
  // Parabolic refinement of the peak for a sub-frame lag.
  const left = raw[bestLag - 1] ?? bestRaw;
  const right = raw[bestLag + 1] ?? bestRaw;
  const denom = left - 2 * bestRaw + right;
  const shift = denom !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / denom)) : 0;
  const lag = bestLag + shift;
  const meanEnergy = energy / Math.max(1, env.length);
  return { bpm: (60 * frameRate) / lag, strength: meanEnergy > 0 ? Math.min(1, bestRaw / meanEnergy) : 0 };
}

/** Beat frames by dynamic programming (Ellis 2007). */
export function trackBeats(env: Float32Array, period: number, tightness = TIGHTNESS): number[] {
  const n = env.length;
  if (n === 0 || !(period > 1)) return [];
  const score = new Float32Array(n);
  const back = new Int32Array(n).fill(-1);
  const lo = Math.round(period / 2);
  const hi = Math.round(period * 2);
  for (let t = 0; t < n; t += 1) {
    let best = 0;
    let bestPrev = -1;
    for (let prev = t - hi; prev <= t - lo; prev += 1) {
      if (prev < 0) continue;
      const ratio = Math.log((t - prev) / period);
      const candidate = score[prev]! - tightness * ratio * ratio;
      if (bestPrev === -1 || candidate > best) {
        best = candidate;
        bestPrev = prev;
      }
    }
    score[t] = env[t]! + (bestPrev >= 0 && best > 0 ? best : 0);
    back[t] = bestPrev >= 0 && best > 0 ? bestPrev : -1;
  }
  // Start from the best-scoring frame in the last beat period.
  let end = n - 1;
  let endScore = -Infinity;
  for (let t = Math.max(0, n - Math.round(period)); t < n; t += 1) {
    if (score[t]! > endScore) {
      endScore = score[t]!;
      end = t;
    }
  }
  const beats: number[] = [];
  for (let t = end; t >= 0; t = back[t]!) {
    beats.push(t);
    if (back[t]! < 0) break;
  }
  beats.reverse();
  // Extend backwards to the start of the song at the same tempo.
  const first = beats[0];
  if (first !== undefined) {
    const extra: number[] = [];
    for (let t = first - period; t >= 0; t -= period) extra.unshift(Math.round(t));
    return [...extra, ...beats];
  }
  return beats;
}

/** Bars of four: choose the phase whose beats carry the strongest accents. */
export function groupBars(beatFrames: number[], env: Float32Array, beatsPerBar = 4): number[] {
  if (beatFrames.length === 0) return [];
  let bestPhase = 0;
  let bestSum = -Infinity;
  for (let phase = 0; phase < beatsPerBar; phase += 1) {
    let sum = 0;
    let count = 0;
    for (let i = phase; i < beatFrames.length; i += beatsPerBar) {
      const f = beatFrames[i]!;
      // Accent around the beat (±1 frame).
      sum += Math.max(env[f] ?? 0, env[f - 1] ?? 0, env[f + 1] ?? 0);
      count += 1;
    }
    const mean = count > 0 ? sum / count : 0;
    if (mean > bestSum + 1e-9) {
      bestSum = mean;
      bestPhase = phase;
    }
  }
  const bars: number[] = [];
  // A bar may start before the first counted downbeat: keep the pickup as bar 0.
  if (bestPhase > 0) bars.push(beatFrames[0]!);
  for (let i = bestPhase; i < beatFrames.length; i += beatsPerBar) bars.push(beatFrames[i]!);
  return bars;
}

/** Analyse mono samples (any rate; 22.05 kHz is plenty). */
export function analyzeBeats(samples: Float32Array, sampleRate: number): BeatAnalysis {
  const durationMs = Math.round((samples.length / sampleRate) * 1000);
  const { env, frameRate } = onsetEnvelope(samples, sampleRate);
  const { bpm, strength } = estimateTempo(env, frameRate);
  const period = (60 * frameRate) / bpm;
  const beats = trackBeats(env, period);
  const bars = groupBars(beats, env);
  // Frame index marks the frame start; the onset sits half a frame later.
  const offsetMs = (FRAME / 2 / sampleRate) * 1000;
  const barsMs = bars
    .map((f) => Math.round((f / frameRate) * 1000 + offsetMs))
    .filter((ms, i, all) => ms >= 0 && ms < durationMs && (i === 0 || ms > all[i - 1]!));
  return {
    version: BEAT_ANALYSIS_VERSION,
    bpm: Math.round(bpm * 10) / 10,
    barsMs: barsMs.slice(0, MAX_STORED_BARS),
    confidence: Math.round(Math.min(1, strength) * 100) / 100,
    durationMs,
  };
}

/** Stored bar list cap: 30 minutes at 180 BPM. */
export const MAX_STORED_BARS = 1400;

/** Sanity check for analysis that arrives from a browser. */
export function isPlausibleBarGrid(input: { bpm: number; barsMs: number[]; durationMs: number }): boolean {
  if (!(input.bpm >= MIN_BPM - 5 && input.bpm <= MAX_BPM + 5)) return false;
  if (input.barsMs.length === 0 || input.barsMs.length > MAX_STORED_BARS) return false;
  const barMs = (4 * 60_000) / input.bpm;
  for (let i = 0; i < input.barsMs.length; i += 1) {
    const ms = input.barsMs[i]!;
    if (!Number.isFinite(ms) || ms < 0 || ms > input.durationMs) return false;
    if (i > 0) {
      const gap = ms - input.barsMs[i - 1]!;
      if (gap < barMs * 0.4 || gap > barMs * 2.5) return false;
    }
  }
  return true;
}
