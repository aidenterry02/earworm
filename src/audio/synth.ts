import { PATCHES, TAIL, barLength, patchDuration, type Drum, type Patch } from '../data/patches';
import { hash, seeded } from '../lib/format';
import { parseKey } from '../lib/keys';
import type { Track } from '../types';

const RATE = 44100;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** One-shot drum sounds, computed sample by sample. */
function drumHit(ctx: BaseAudioContext, drum: Drum): AudioBuffer {
  const random = seeded(hash(drum));
  const noise = () => random() * 2 - 1;
  const length = { kick: 0.42, snare: 0.24, clap: 0.26, rim: 0.06, hat: 0.05, open: 0.24, shaker: 0.07 }[drum];
  const buffer = ctx.createBuffer(1, Math.ceil(length * RATE), RATE);
  const out = buffer.getChannelData(0);
  let phase = 0;
  let last = 0;
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const n = noise();
    // Two gentle one-pole filters: `high` keeps the fizz, `low` keeps the body.
    const high = n - last;
    last = n;
    low += (n - low) * 0.35;
    let v = 0;
    switch (drum) {
      case 'kick':
        phase += (2 * Math.PI * (46 + 130 * Math.exp(-t * 38))) / RATE;
        v = Math.sin(phase) * Math.exp(-t * 9) + low * 0.25 * Math.exp(-t * 300);
        break;
      case 'snare':
        v = low * 0.75 * Math.exp(-t * 20) + Math.sin(2 * Math.PI * 188 * t) * 0.55 * Math.exp(-t * 28);
        break;
      case 'clap': {
        const burst = t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 24);
        v = (low * 0.6 + high * 0.15) * burst;
        break;
      }
      case 'rim':
        v = (Math.sin(2 * Math.PI * 1720 * t) + Math.sin(2 * Math.PI * 820 * t)) * 0.4 * Math.exp(-t * 110);
        break;
      case 'hat':
        v = high * 0.3 * Math.exp(-t * 95);
        break;
      case 'open':
        v = high * 0.26 * Math.exp(-t * 17);
        break;
      case 'shaker':
        v = high * 0.2 * Math.sin((Math.PI * i) / out.length) ** 2;
        break;
    }
    out[i] = v * Math.min(1, (out.length - i) / 200);
  }
  return buffer;
}

const DRUM_LEVEL: Record<Drum, number> = { kick: 0.95, snare: 0.6, clap: 0.6, rim: 0.4, hat: 0.4, open: 0.4, shaker: 0.4 };
const DRUM_PAN: Record<Drum, number> = { kick: 0, snare: 0, clap: 0.05, rim: -0.3, hat: 0.2, open: 0.2, shaker: -0.35 };

function roomImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(2, Math.ceil(seconds * RATE), RATE);
  for (let c = 0; c < 2; c++) {
    const random = seeded(77 + c);
    const data = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      low += (random() * 2 - 1 - low) * 0.4;
      data[i] = low * (1 - i / data.length) ** 3;
    }
  }
  return buffer;
}

/** Quiet surface noise with the odd pop. */
function vinylDust(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, 7 * RATE, RATE);
  const data = buffer.getChannelData(0);
  const random = seeded(33);
  let pop = 0;
  for (let i = 0; i < data.length; i++) {
    if (random() < 5 / RATE) pop = random() * 0.35;
    pop *= 0.985;
    data[i] = (random() * 2 - 1) * (0.012 + pop);
  }
  return buffer;
}

interface Rig {
  ctx: OfflineAudioContext;
  /** Notes and hits waiting to be created, see `render`. */
  jobs: { at: number; run: () => void }[];
  drums: GainNode;
  /** Chords, pads and lead go through here so the kick can duck them. */
  music: GainNode;
  low: GainNode;
  echo: GainNode;
  room: GainNode;
}

function buildRig(ctx: OfflineAudioContext, bpm: number): Rig {
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14;
  master.ratio.value = 3;
  master.attack.value = 0.008;
  master.release.value = 0.16;
  master.connect(ctx.destination);
  const bus = (level: number) => {
    const g = ctx.createGain();
    g.gain.value = level;
    return g;
  };
  const [drums, music, low, echo, room] = [bus(0.8), bus(0.75), bus(0.75), bus(1), bus(1)];
  drums.connect(master);
  music.connect(master);
  low.connect(master);

  // Dotted-eighth echo that gets darker with every repeat.
  const delay = ctx.createDelay(2);
  delay.delayTime.value = Math.min(1.9, (60 / bpm) * 0.75);
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 2200;
  const feedback = bus(0.52);
  echo.connect(delay).connect(damp).connect(feedback).connect(delay);
  damp.connect(music);

  const reverb = ctx.createConvolver();
  // The reverb is most of the render cost, and that cost grows with its length.
  reverb.buffer = roomImpulse(ctx, 1.3);
  room.connect(reverb).connect(music);
  return { ctx, jobs: [], drums, music, low, echo, room };
}

interface VoiceShape {
  /** Oscillators stacked per note: waveform, frequency multiple, level, detune in cents. */
  stack: [OscillatorType, number, number, number][];
  attack: number;
  /** Fades to this share of the level while held; 0 is a plucked sound. */
  sustain: number;
  decay: number;
  release: number;
  level: number;
  filter?: { type: BiquadFilterType; from: number; to: number; q: number };
}

const VOICES = {
  sub: { stack: [['sine', 1, 1, 0], ['triangle', 1, 0.22, 0]], attack: 0.012, sustain: 0.8, decay: 0.3, release: 0.06, level: 0.55 },
  round: { stack: [['triangle', 1, 1, 0], ['sine', 1, 0.5, 0]], attack: 0.006, sustain: 0.6, decay: 0.25, release: 0.05, level: 0.5, filter: { type: 'lowpass', from: 900, to: 260, q: 1 } },
  organ: { stack: [['sine', 1, 1, 0], ['sine', 2, 0.55, 0], ['sine', 3, 0.3, 0]], attack: 0.004, sustain: 0.55, decay: 0.12, release: 0.04, level: 0.45 },
  pick: { stack: [['sawtooth', 1, 0.7, 0], ['sine', 1, 0.7, 0]], attack: 0.004, sustain: 0.45, decay: 0.12, release: 0.04, level: 0.42, filter: { type: 'lowpass', from: 1500, to: 380, q: 2 } },
  keys: { stack: [['sine', 1, 1, -3], ['sine', 2, 0.18, 4], ['triangle', 1, 0.3, 5]], attack: 0.006, sustain: 0.35, decay: 0.7, release: 0.12, level: 0.17 },
  stab: { stack: [['sawtooth', 1, 0.6, -7], ['sawtooth', 1, 0.6, 7]], attack: 0.004, sustain: 0.3, decay: 0.16, release: 0.09, level: 0.13, filter: { type: 'lowpass', from: 2600, to: 500, q: 2 } },
  skank: { stack: [['square', 1, 0.5, 0], ['sine', 2, 0.6, 0]], attack: 0.004, sustain: 0.4, decay: 0.07, release: 0.05, level: 0.16, filter: { type: 'bandpass', from: 1300, to: 900, q: 0.7 } },
  strings: { stack: [['sawtooth', 1, 0.5, -9], ['sawtooth', 1, 0.5, 8], ['sine', 0.5, 0.35, 0]], attack: 0.35, sustain: 0.9, decay: 0.8, release: 0.7, level: 0.075, filter: { type: 'lowpass', from: 700, to: 1300, q: 0.6 } },
  bell: { stack: [['sine', 1, 1, 0], ['sine', 2.76, 0.16, 0], ['sine', 2, 0.25, 3]], attack: 0.004, sustain: 0.06, decay: 0.7, release: 0.5, level: 0.15 },
  vox: { stack: [['sawtooth', 1, 1, -5], ['sawtooth', 1, 0.7, 6]], attack: 0.018, sustain: 0.7, decay: 0.2, release: 0.06, level: 0.3, filter: { type: 'bandpass', from: 760, to: 1150, q: 5 } },
  pluck: { stack: [['triangle', 1, 1, 0], ['square', 1, 0.12, 4]], attack: 0.003, sustain: 0.1, decay: 0.22, release: 0.12, level: 0.17 },
} satisfies Record<string, VoiceShape>;

function playNote(rig: Rig, voice: keyof typeof VOICES, midi: number, at: number, length: number, outs: [AudioNode, number][]) {
  rig.jobs.push({ at, run: () => startNote(rig, voice, midi, at, length, outs) });
}

function startNote(rig: Rig, voice: keyof typeof VOICES, midi: number, at: number, length: number, outs: [AudioNode, number][]) {
  const { ctx } = rig;
  const v: VoiceShape = VOICES[voice];
  const amp = ctx.createGain();
  const peak = at + Math.min(v.attack, length);
  const off = Math.max(peak, at + length);
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(v.level, peak);
  amp.gain.setTargetAtTime(v.level * v.sustain, peak, v.decay / 2);
  amp.gain.setTargetAtTime(0, off, v.release / 3);
  const stop = off + v.release * 2.2;

  let input: AudioNode = amp;
  if (v.filter) {
    const f = ctx.createBiquadFilter();
    f.type = v.filter.type;
    f.Q.value = v.filter.q;
    // Updating the sweep once per block instead of once per sample sounds the same and renders faster.
    for (const param of [f.frequency, f.Q, f.gain, f.detune]) param.automationRate = 'k-rate';
    f.frequency.setValueAtTime(v.filter.from, at);
    f.frequency.exponentialRampToValueAtTime(v.filter.to, at + Math.max(0.05, Math.min(length, 0.4 + v.attack * 4)));
    f.connect(amp);
    input = f;
  }
  for (const [type, multiple, level, detune] of v.stack) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz(midi) * multiple;
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g).connect(input);
    osc.start(at);
    osc.stop(stop);
    osc.onended = () => amp.disconnect();
  }
  for (const [node, level] of outs) {
    if (level <= 0) continue;
    if (level === 1) amp.connect(node);
    else {
      const send = ctx.createGain();
      send.gain.value = level;
      amp.connect(send).connect(node);
    }
  }
}

function schedulePatch(rig: Rig, patch: Patch) {
  const { ctx } = rig;
  const step = barLength(patch.bpm) / 16;
  const timeOf = (bar: number, s: number) => (bar * 16 + s + (Math.round(s) % 2 ? patch.swing : 0)) * step;
  const wet: [AudioNode, number][] = [[rig.music, 1], [rig.echo, patch.echo], [rig.room, patch.room]];
  const hits = new Map<Drum, AudioBuffer>();
  const pans = new Map<Drum, StereoPannerNode>();
  const kicks: number[] = [];

  const hit = (drum: Drum, at: number, velocity: number) => {
    if (!hits.has(drum)) {
      hits.set(drum, drumHit(ctx, drum));
      const pan = ctx.createStereoPanner();
      pan.pan.value = DRUM_PAN[drum];
      pan.connect(rig.drums);
      pans.set(drum, pan);
    }
    rig.jobs.push({
      at,
      run: () => {
        const src = ctx.createBufferSource();
        src.buffer = hits.get(drum)!;
        const g = ctx.createGain();
        g.gain.value = DRUM_LEVEL[drum] * velocity;
        src.connect(g).connect(pans.get(drum)!);
        src.start(at);
        src.onended = () => g.disconnect();
      },
    });
    if (drum === 'kick') kicks.push(at);
  };

  let bar = 0;
  for (const section of patch.sections) {
    const layers = new Set(section.layers);
    if (layers.has('dust')) {
      const dust = ctx.createBufferSource();
      dust.buffer = vinylDust(ctx);
      dust.loop = true;
      dust.connect(rig.drums);
      dust.start(bar * 16 * step);
      dust.stop((bar + section.bars) * 16 * step);
    }
    for (let i = 0; i < section.bars; i++, bar++) {
      for (const [drum, pattern] of Object.entries(patch.drums) as [Drum, string][]) {
        if (!layers.has(drum)) continue;
        const offset = (bar * 16) % pattern.length;
        for (let s = 0; s < 16; s++) {
          const c = pattern[offset + s];
          if (c === 'x' || c === 'o') hit(drum, timeOf(bar, s), c === 'x' ? 1 : 0.4);
        }
      }
      const { voicings, sound, rhythm } = patch.harmony;
      const voicing = voicings[bar % voicings.length];
      if (layers.has('chords')) {
        for (const [s, len] of rhythm) for (const m of voicing) playNote(rig, sound, m, timeOf(bar, s), len * step, wet);
      }
      if (layers.has('pad')) {
        for (const m of voicing) playNote(rig, 'strings', m, timeOf(bar, 0), 16 * step, wet);
      }
      for (const name of ['bass', 'lead'] as const) {
        const part = patch[name];
        if (!part || !layers.has(name)) continue;
        const from = (bar % part.bars) * 16;
        for (const [s, midi, len] of part.notes) {
          if (s < from || s >= from + 16) continue;
          playNote(rig, part.sound, midi, timeOf(bar, s - from), len * step * 0.95, name === 'bass' ? [[rig.low, 1]] : wet);
        }
      }
    }
  }

  if (patch.pump) {
    const g = rig.music.gain;
    const full = g.value;
    for (const at of kicks) {
      g.setValueAtTime(full * 0.45, at);
      g.linearRampToValueAtTime(full, at + step * 3);
    }
  }
}

const DRONE_BARS = 16;

/** For entries with no audio of their own: a held chord in the track's key with a soft pulse at its tempo. */
function scheduleDrone(rig: Rig, key: string, bpm: number) {
  const { root, minor } = parseKey(key) ?? { root: 9, minor: true };
  const base = 48 + ((root + 5) % 12) - 5;
  const third = minor ? 3 : 4;
  const wet: [AudioNode, number][] = [[rig.music, 1], [rig.echo, 0.25], [rig.room, 0.6]];
  const bar = barLength(bpm);
  for (let i = 0; i < DRONE_BARS; i += 4) {
    for (const n of [0, 7, 12 + third, 19, i % 8 ? 14 : 24]) playNote(rig, 'strings', base + n, i * bar, 4 * bar, wet);
    playNote(rig, 'sub', base - 12, i * bar, 4 * bar * 0.98, [[rig.low, 0.8]]);
  }
  for (let beat = 0; beat < DRONE_BARS * 4; beat++) {
    playNote(rig, 'pluck', base + 24 + (beat % 4 ? 0 : 7), (beat * bar) / 4, 0.08, [[rig.music, beat % 4 ? 0.35 : 0.7], [rig.echo, 0.3]]);
  }
}

/**
 * Runs the render, pausing every half second to create only the notes that come next.
 * Building the whole song up front leaves thousands of idle nodes in the graph and is many times slower.
 */
function render({ ctx, jobs }: Rig): Promise<AudioBuffer> {
  const WINDOW = 0.5;
  const windows: (typeof jobs)[] = [];
  for (const job of jobs) (windows[Math.floor(job.at / WINDOW)] ??= []).push(job);
  windows.forEach((batch, i) => {
    const run = () => batch.forEach((job) => job.run());
    if (i === 0) return run();
    // Pause slightly early, so the first notes of the window aren't already late.
    void ctx.suspend(i * WINDOW - 0.02).then(() => {
      run();
      return ctx.resume();
    });
  });
  return ctx.startRendering();
}

/** Renders a demo arrangement, or a drone in the track's key and tempo, into a buffer. */
export async function renderSynth(track: Pick<Track, 'source' | 'bpm' | 'key'>): Promise<AudioBuffer> {
  const patch = track.source.kind === 'synth' && track.source.patch ? PATCHES[track.source.patch] : undefined;
  const bpm = patch?.bpm ?? track.bpm ?? 90;
  const duration = patch ? patchDuration(patch) : DRONE_BARS * barLength(bpm) + TAIL;
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * RATE), RATE);
  const rig = buildRig(ctx, bpm);
  if (patch) schedulePatch(rig, patch);
  else scheduleDrone(rig, track.key, bpm);
  const buffer = await render(rig);

  // Bring every render to the same peak level.
  let peak = 0;
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  for (const data of channels) for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak > 0) for (const data of channels) for (let i = 0; i < data.length; i++) data[i] *= 0.85 / peak;
  return buffer;
}
