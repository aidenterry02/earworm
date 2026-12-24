import { clamp, hash, seeded } from '../lib/format';
import { PATCHES, TAIL, barLength, patchDuration, type Patch } from './patches';
import type { Track } from '../types';

export const PEAK_COUNT = 400;

const WEIGHT: Record<string, number> = { kick: 34, snare: 14, clap: 12, bass: 18, chords: 14, pad: 14, lead: 10, hat: 4, open: 4, rim: 6, shaker: 2, dust: 2 };

/** Waveform for a demo arrangement: loudness follows the sections, bumps follow the kick and snare. */
function patchPeaks(patch: Patch, random: () => number): number[] {
  const total = patchDuration(patch);
  const bar = barLength(patch.bpm);
  const secs: { end: number; layers: string[] }[] = [];
  let end = 0;
  for (const x of patch.sections) secs.push({ end: (end += x.bars * bar), layers: x.layers });

  return Array.from({ length: PEAK_COUNT }, (_, i) => {
    const t = (i / PEAK_COUNT) * total;
    if (t > end) return Math.round(20 * (1 - (t - end) / TAIL));
    const { layers } = secs.find((x) => t < x.end) ?? secs[secs.length - 1];
    const level = layers.reduce((n, l) => n + (WEIGHT[l] ?? 0), 0);
    return Math.round(clamp(level * (0.62 + random() * 0.45), 4, 100));
  });
}

/** Plausible waveform for audio that hasn't been decoded yet: an intro, some phrases, an outro. */
function genericPeaks(random: () => number): number[] {
  const phrases = Array.from({ length: 10 }, (_, i) => (i === 0 || i === 9 ? 0.35 : 0.5 + random() * 0.45));
  return Array.from({ length: PEAK_COUNT }, (_, i) => {
    const level = phrases[Math.floor((i / PEAK_COUNT) * phrases.length)];
    return Math.round(clamp(level * (0.55 + random() * 0.5) * 100, 4, 100));
  });
}

const cache = new Map<string, number[]>();

/** Stand-in waveform, always the same for a given track. Replaced by measured peaks after first play. */
export function mockPeaks(track: Track): number[] {
  let peaks = cache.get(track.id);
  if (!peaks) {
    const random = seeded(hash(track.id));
    const patch = track.source.kind === 'synth' && track.source.patch ? PATCHES[track.source.patch] : undefined;
    peaks = patch ? patchPeaks(patch, random) : genericPeaks(random);
    cache.set(track.id, peaks);
  }
  return peaks;
}

/** Measures a decoded buffer: one 0-100 value per slice, loudest slice at 100. */
export function measurePeaks(buffer: AudioBuffer): number[] {
  const channel = buffer.getChannelData(0);
  const size = channel.length / PEAK_COUNT;
  const rms = Array.from({ length: PEAK_COUNT }, (_, i) => {
    const from = Math.floor(i * size);
    const to = Math.floor((i + 1) * size);
    const stride = Math.max(1, Math.floor((to - from) / 1500));
    let sum = 0;
    let n = 0;
    for (let j = from; j < to; j += stride, n++) sum += channel[j] * channel[j];
    return Math.sqrt(sum / Math.max(1, n));
  });
  const max = Math.max(...rms, 1e-6);
  return rms.map((v) => Math.round(Math.pow(v / max, 0.8) * 100));
}
