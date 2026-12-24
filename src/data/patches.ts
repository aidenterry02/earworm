/**
 * Step-sequencer arrangements behind the demo library. `audio/synth.ts` renders them.
 * One bar is 16 steps. Notes are [step, MIDI note, length in steps].
 */
export type Note = [step: number, midi: number, length: number];
export type Drum = 'kick' | 'snare' | 'clap' | 'rim' | 'hat' | 'open' | 'shaker';
export type Layer = Drum | 'bass' | 'chords' | 'pad' | 'lead' | 'dust';

export interface Patch {
  bpm: number;
  /** How late every second 16th lands: 0 is straight, 0.33 is a full triplet shuffle. */
  swing: number;
  /** The arrangement: how many bars, and which layers play. */
  sections: { bars: number; layers: Layer[] }[];
  /** "x" is a hit, "o" is a ghost note. Patterns repeat, so 32 characters make a two-bar pattern. */
  drums: Partial<Record<Drum, string>>;
  bass?: { sound: 'sub' | 'round' | 'organ' | 'pick'; bars: number; notes: Note[] };
  /** One voicing per bar, repeating. Chords strike on `rhythm`; pads hold the whole bar. */
  harmony: { voicings: number[][]; sound: 'keys' | 'stab' | 'skank' | 'strings'; rhythm: [step: number, length: number][] };
  lead?: { sound: 'bell' | 'vox' | 'pluck'; bars: number; notes: Note[] };
  /** Delay send for chords and lead, 0-1. */
  echo: number;
  /** Reverb send for chords, pads and lead, 0-1. */
  room: number;
  /** Duck chords and pads under the kick. */
  pump?: boolean;
}

const s = (bars: number, layers: string) => ({ bars, layers: layers.split(' ') as Layer[] });

export const PATCHES: Record<string, Patch> = {
  'corner-store-halo': {
    bpm: 88,
    swing: 0.28,
    sections: [
      s(4, 'chords dust'),
      s(4, 'chords dust kick snare hat'),
      s(8, 'chords dust kick snare hat bass'),
      s(4, 'chords dust bass lead'),
      s(8, 'chords dust kick snare hat bass lead'),
      s(4, 'chords dust hat'),
    ],
    drums: {
      kick: 'x......x..x.....x......x..x..o..',
      snare: '....x.......x..o....x..o....x...',
      hat: 'x.o.x.o.x.o.x.oox.o.x.o.x.x.x.o.',
    },
    bass: {
      sound: 'round',
      bars: 4,
      notes: [[0, 38, 5], [7, 38, 2], [10, 41, 4], [16, 31, 5], [23, 31, 2], [26, 34, 4], [32, 36, 5], [39, 36, 2], [42, 40, 4], [48, 41, 6], [55, 41, 2], [58, 36, 3], [62, 37, 2]],
    },
    harmony: {
      voicings: [[53, 57, 60, 64], [53, 58, 62, 69], [52, 58, 62, 69], [52, 57, 60, 67]],
      sound: 'keys',
      rhythm: [[0, 6], [7, 3], [11, 4]],
    },
    lead: { sound: 'vox', bars: 2, notes: [[2, 69, 2], [5, 72, 1], [6, 69, 3], [18, 67, 2], [21, 65, 1], [22, 62, 5]] },
    echo: 0.15,
    room: 0.18,
  },

  'glasshouse-4am': {
    bpm: 122,
    swing: 0.1,
    sections: [
      s(4, 'kick hat'),
      s(8, 'kick hat clap chords'),
      s(8, 'kick hat clap open chords bass'),
      s(4, 'chords pad lead'),
      s(12, 'kick hat clap open shaker chords bass pad lead'),
      s(4, 'kick hat chords'),
    ],
    drums: {
      kick: 'x...x...x...x...',
      clap: '....x.......x...',
      hat: 'o.o.o.o.o.o.o.oo',
      open: '..x...x...x...x.',
      shaker: 'oxoooxoooxoooxoo',
    },
    bass: { sound: 'round', bars: 4, notes: [[3, 33, 2], [6, 33, 2], [11, 36, 2], [14, 33, 2], [19, 33, 2], [22, 33, 2], [27, 31, 2], [30, 32, 2], [35, 29, 2], [38, 29, 2], [43, 33, 2], [46, 29, 2], [51, 29, 2], [54, 29, 2], [59, 31, 2], [62, 32, 2]] },
    harmony: {
      voicings: [[60, 64, 67, 71], [60, 64, 67, 71], [57, 60, 64, 67], [57, 60, 64, 67]],
      sound: 'stab',
      rhythm: [[0, 2], [3, 2], [6, 2], [10, 3]],
    },
    lead: { sound: 'bell', bars: 4, notes: [[4, 76, 4], [12, 79, 3], [20, 83, 6], [36, 81, 4], [44, 79, 3], [52, 76, 6]] },
    echo: 0.3,
    room: 0.3,
    pump: true,
  },

  'kiosk-dub': {
    bpm: 74,
    swing: 0.16,
    sections: [
      s(2, 'rim hat'),
      s(4, 'kick rim hat bass'),
      s(8, 'kick rim hat bass chords'),
      s(4, 'kick rim chords lead'),
      s(4, 'kick rim hat bass chords lead'),
      s(2, 'chords lead'),
    ],
    drums: { kick: '........x.......', rim: '........x.....o.', hat: 'x.x.x.x.x.x.x.xo' },
    bass: { sound: 'sub', bars: 2, notes: [[0, 31, 4], [5, 34, 2], [8, 38, 3], [12, 34, 3], [16, 36, 4], [22, 39, 2], [24, 36, 3], [28, 34, 2], [30, 33, 2]] },
    harmony: { voicings: [[58, 62, 67], [60, 63, 67]], sound: 'skank', rhythm: [[4, 1.4], [12, 1.4]] },
    lead: { sound: 'pluck', bars: 4, notes: [[0, 74, 3], [3, 70, 3], [6, 67, 4], [34, 72, 3], [37, 70, 5]] },
    echo: 0.62,
    room: 0.3,
  },

  'ninety-second-summer': {
    bpm: 116,
    swing: 0.06,
    sections: [
      s(4, 'kick clap open'),
      s(4, 'kick clap open bass'),
      s(8, 'kick clap open bass chords hat'),
      s(4, 'chords pad clap lead'),
      s(12, 'kick clap open bass chords hat pad lead'),
      s(4, 'kick clap bass'),
    ],
    drums: { kick: 'x...x...x...x...', clap: '....x.......x...', open: '..x...x...x...x.', hat: 'x.oxx.oxx.oxx.ox' },
    bass: { sound: 'pick', bars: 2, notes: [[0, 28, 1.5], [2, 40, 1], [4, 28, 1.5], [6, 40, 1], [8, 28, 1.5], [10, 40, 1], [12, 31, 1.5], [14, 32, 1.5], [16, 33, 1.5], [18, 45, 1], [20, 33, 1.5], [22, 45, 1], [24, 33, 1.5], [26, 45, 1], [28, 31, 1.5], [30, 30, 1.5]] },
    harmony: {
      voicings: [[59, 62, 64, 67], [57, 61, 64, 67]],
      sound: 'stab',
      rhythm: [[0, 1], [3, 1], [6, 1.5], [11, 1], [14, 1]],
    },
    lead: { sound: 'pluck', bars: 4, notes: [[2, 76, 2], [4, 79, 2], [6, 83, 4], [18, 81, 2], [20, 79, 2], [22, 76, 4], [34, 76, 2], [36, 79, 2], [38, 86, 4], [50, 85, 2], [52, 81, 6]] },
    echo: 0.18,
    room: 0.2,
    pump: true,
  },

  'wet-concrete': {
    bpm: 132,
    swing: 0.3,
    sections: [
      s(4, 'pad lead'),
      s(4, 'pad lead hat snare'),
      s(12, 'kick snare hat shaker bass chords'),
      s(4, 'pad lead rim'),
      s(12, 'kick snare hat shaker rim bass chords lead'),
      s(4, 'pad kick snare'),
    ],
    drums: { kick: 'x.........x.....x......x..x.....', snare: '....x.......x...', hat: '..x...x...x...x...x..xx...x...xx', shaker: 'o.oxo.oxo.oxo.ox', rim: '.......x.o.............x.o..x...' },
    bass: { sound: 'organ', bars: 2, notes: [[0, 41, 2], [3, 41, 1], [6, 44, 2], [10, 41, 3], [15, 39, 1], [16, 37, 2], [19, 37, 1], [22, 41, 2], [26, 37, 2], [29, 39, 2]] },
    harmony: { voicings: [[56, 60, 63, 67], [56, 60, 61, 65]], sound: 'stab', rhythm: [[3, 1.5], [10, 1.5]] },
    lead: { sound: 'vox', bars: 2, notes: [[0, 72, 1], [2, 72, 1], [3, 75, 2], [7, 68, 1], [10, 67, 3], [18, 72, 1], [19, 75, 1], [22, 77, 2], [26, 72, 4]] },
    echo: 0.28,
    room: 0.35,
  },

  'paper-lanterns': {
    bpm: 172,
    swing: 0,
    sections: [
      s(8, 'pad lead'),
      s(8, 'pad lead hat'),
      s(16, 'pad kick snare hat bass'),
      s(4, 'pad lead'),
      s(16, 'pad kick snare hat shaker bass lead'),
    ],
    drums: { kick: 'x.x.......xx....x.x.......x.....', snare: '....x..o.o..x..o....x..o.o....x.', hat: 'x.x.x.x.x.x.x.x.', shaker: 'oxoxoxoxoxoxoxox' },
    bass: { sound: 'sub', bars: 4, notes: [[0, 37, 14], [16, 37, 6], [26, 35, 5], [32, 33, 14], [48, 33, 6], [58, 35, 5]] },
    harmony: { voicings: [[52, 56, 59, 63], [52, 56, 59, 63], [52, 56, 57, 61], [52, 56, 57, 61]], sound: 'strings', rhythm: [[0, 16]] },
    lead: { sound: 'bell', bars: 4, notes: [[0, 80, 4], [6, 83, 4], [12, 87, 6], [32, 85, 4], [38, 83, 4], [44, 80, 8]] },
    echo: 0.35,
    room: 0.5,
  },

  'slow-elevator': {
    bpm: 64,
    swing: 0,
    sections: [s(4, 'pad dust'), s(4, 'pad dust lead'), s(4, 'pad dust lead bass'), s(4, 'pad dust')],
    drums: {},
    bass: { sound: 'sub', bars: 4, notes: [[0, 36, 15], [16, 33, 15], [32, 41, 15], [48, 43, 15]] },
    harmony: { voicings: [[55, 59, 62, 64], [55, 59, 60, 64], [57, 60, 64, 71], [55, 60, 62, 69]], sound: 'strings', rhythm: [[0, 16]] },
    lead: { sound: 'bell', bars: 4, notes: [[4, 79, 6], [11, 83, 5], [22, 76, 8], [38, 83, 6], [45, 81, 3], [54, 74, 9]] },
    echo: 0.5,
    room: 0.75,
  },

  'motorik-postcard': {
    bpm: 144,
    swing: 0,
    sections: [
      s(4, 'kick snare hat'),
      s(8, 'kick snare hat bass'),
      s(12, 'kick snare hat bass lead'),
      s(12, 'kick snare hat open bass lead pad'),
      s(4, 'lead pad'),
    ],
    drums: { kick: 'x.x...x.x.x...x.', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.', open: 'x...............................' },
    bass: { sound: 'pick', bars: 1, notes: [[0, 38, 1.8], [2, 38, 1.8], [4, 38, 1.8], [6, 38, 1.8], [8, 38, 1.8], [10, 38, 1.8], [12, 38, 1.8], [14, 38, 1.8]] },
    harmony: { voicings: [[57, 62, 64, 66], [57, 62, 64, 66], [59, 62, 67, 69], [59, 62, 67, 69]], sound: 'strings', rhythm: [[0, 16]] },
    lead: {
      sound: 'pluck',
      bars: 3,
      notes: Array.from({ length: 24 }, (_, i): Note => [i * 2, [74, 78, 81][i % 3], 2]),
    },
    echo: 0.3,
    room: 0.3,
  },
};

export const barLength = (bpm: number) => 240 / bpm;

/** Seconds the last notes are given to ring out. */
export const TAIL = 2;

export const patchDuration = (p: Patch) =>
  p.sections.reduce((n, x) => n + x.bars, 0) * barLength(p.bpm) + TAIL;
