import type { Crate, Track } from '../types';
import { PATCHES, barLength, patchDuration } from './patches';

type Seed = Pick<Track, 'title' | 'artist' | 'album' | 'year' | 'genre' | 'key' | 'moods' | 'notes'> & {
  patch: string;
  favorite?: boolean;
  /** Marker positions are given in bars, so they land exactly on the arrangement. */
  markers: [bar: number, label: string][];
  loopBars?: [number, number];
};

// The artists and releases are invented. Every note and marker describes what the built-in sketch really plays.
const SEEDS: Seed[] = [
  {
    patch: 'corner-store-halo',
    title: 'Corner Store Halo', artist: 'Lowell Fenn', album: 'Receipts & Rain', year: 1997, genre: 'Boom bap', key: 'D minor',
    moods: ['Dusty', 'Late night', 'Head-nod'],
    favorite: true,
    loopBars: [8, 12],
    notes: `The hook is the **chord loop**, not the voice. Dm9, Gm9, C13, Fmaj9: it keeps walking home to F and then slips back to D minor before you can settle.

- **Drum pocket:** the 16ths swing about 28%, and the second kick lands a hair late, so the bar leans back.
- **Bass** hits with that late kick, on the last 16th of beat two. Mute it and the groove falls apart.
- **Vocal chop:** a short question on A, then an answer that always falls back to D.

*Try this:* loop bars 9 to 12 and count how long it takes to get bored.`,
    markers: [[4, 'Drums drop in under the keys'], [8, 'Bass enters and the pocket locks'], [16, 'Drums out, vocal chop takes over'], [20, 'Everything back at once'], [28, 'Keys, hats and dust to the end']],
  },
  {
    patch: 'glasshouse-4am',
    title: 'Glasshouse, 4 a.m.', artist: 'Ines Vardo', album: 'Condensation EP', year: 2009, genre: 'Deep house', key: 'A minor',
    moods: ['Late night', 'Hypnotic', 'Warm'],
    favorite: true,
    notes: `Two chords for a whole record: Am9 to Fmaj9. **Three of the four notes** (C, E, G) are in both, so you feel the floor move while the ceiling stays put.

- The bass never plays on the kick. It fills the holes on the offbeats.
- Chords duck under every kick. That breathing *is* the melody for the first minute.
- The bell only plays six notes, and leaves most of the last bar empty.`,
    markers: [[4, 'Chord stabs and clap come in'], [12, 'Bassline starts, open hat lifts it'], [20, 'Breakdown: no kick, first bell melody'], [24, 'Kick returns with shaker on top'], [36, 'Stripped back to stabs for the mix out']],
  },
  {
    patch: 'kiosk-dub',
    title: 'Kiosk Dub', artist: 'Marlon Achebe & The Tellers', album: 'Exact Change Version', year: 1978, genre: 'Dub', key: 'G minor',
    moods: ['Hypnotic', 'Sun-baked', 'Head-nod'],
    notes: `**One-drop:** no kick on beat one, ever. Kick and rim land together on three and your body fills in the rest.

- The organ skank is a single short chop on two and four. The **echo** plays the rest of the part.
- Echo time is a dotted eighth, so every other repeat falls *between* the hats.
- The bass is the lead vocal. Hum it once and it stays all day.`,
    markers: [[2, 'Bass and one-drop enter'], [6, 'First organ skank, listen to the echo tail'], [14, 'Bass drops out, plucked line floats over the gap'], [18, 'Bass is back under everything']],
  },
  {
    patch: 'ninety-second-summer',
    title: 'Ninety Second Summer', artist: 'Coral Avenue', album: 'Poolside Accounting', year: 1981, genre: 'Disco', key: 'E minor',
    moods: ['Euphoric', 'Sun-baked', 'Peak time'],
    favorite: true,
    notes: `Em7 to A7 and nothing else. The **C♯ in the A7** is the whole trick: it turns a sad minor key into a sunny one.

- **Octave bass** bounces on every eighth, then walks G, G♯ up into the A.
- Guitar-style stabs hit on 1, the "a" of 1, the "and" of 2, the "a" of 3 and the "and" of 4.
- Open hat on every offbeat. Take it away and it stops being disco.`,
    markers: [[4, 'Octave bass kicks off'], [8, 'Chord stabs join'], [16, 'Breakdown: claps, strings and lead'], [20, 'Kick and bass slam back in'], [32, 'Drums and bass only']],
  },
  {
    patch: 'wet-concrete',
    title: 'Wet Concrete', artist: 'Juno Okafor', album: 'Night Bus White Label', year: 2003, genre: 'UK garage', key: 'F minor',
    moods: ['Moody', 'Late night', 'Peak time'],
    notes: `The kick **skips beat three**, so every bar trips forward and catches itself on the snare.

- Swing is close to a full triplet shuffle. At 132 BPM that is what makes it feel fast and lazy at once.
- **Vocal chop** is one vowel, re-pitched across nine hits. No words means nothing to get tired of.
- Organ bass has almost no sub, so it reads on phone speakers too.`,
    markers: [[4, 'Snare and hats set up the swing'], [8, 'Drop: 2-step kick and organ bass'], [20, 'Vocal chop alone over strings'], [24, 'Second drop with the chop on top'], [36, 'Bass out']],
  },
  {
    patch: 'paper-lanterns',
    title: 'Paper Lanterns', artist: 'Hollis Tan', album: 'Tideline 02', year: 1996, genre: 'Drum & bass', key: 'C♯ minor',
    moods: ['Dreamy', 'Euphoric', 'Hypnotic'],
    notes: `Two speeds at once. Drums run at 172, but the **pads and bass move at half that**, so you can dance to it or sleep to it.

- The snare moves off beat four at the end of every second bar. That late hit is the bit you end up tapping on tables.
- C♯m9 to Amaj9 over a sub that holds for almost a whole bar.
- *Sixteen bars of intro* before the break. The wait is part of the hook.`,
    markers: [[8, 'Hats fade the tempo in'], [16, 'Break and sub drop together'], [32, 'Four bars of air'], [36, 'Break returns with bells and shaker']],
  },
  {
    patch: 'slow-elevator',
    title: 'Slow Elevator', artist: 'Mira Solvang', album: 'Rooms Without Clocks', year: 2016, genre: 'Ambient', key: 'C major',
    moods: ['Dreamy', 'Warm'],
    notes: `No drums, so the **chord changes are the rhythm**. One every 3.75 seconds, about as long as a slow breath.

- Each chord keeps at least one note from the last, so it drifts instead of moving.
- The bell enters *late* against the bar every time. That hesitation makes it sound played, not programmed.
- Good to layer under something at 128: it is exactly half.`,
    markers: [[4, 'Bell melody begins'], [8, 'Sub bass opens the floor'], [12, 'Bell and bass leave, strings stay']],
  },
  {
    patch: 'motorik-postcard',
    title: 'Motorik Postcard', artist: 'Autobahnhof Süd', album: 'Kilometer Null', year: 1974, genre: 'Krautrock', key: 'D major',
    moods: ['Driving', 'Euphoric', 'Sun-baked'],
    notes: `A **three-note arpeggio over a four-beat bar**. D, F♯, A in eighths takes three bars to line up with the drums again, so the accent keeps moving.

- Bass plays one note. *One.* Eight times a bar.
- The beat never fills and never crashes, so the smallest change feels huge.
- Strings lean from D to G every two bars while the bass refuses to follow.`,
    markers: [[4, 'Bass locks onto D and stays'], [12, 'Arpeggio starts drifting across the bar'], [24, 'Strings widen it out'], [36, 'Rhythm section stops, arpeggio keeps going']],
  },
];

const DAY = 86_400_000;

export function seedTracks(): Track[] {
  const now = Date.now();
  return SEEDS.map(({ patch: name, markers, loopBars, favorite = false, ...rest }, i) => {
    const patch = PATCHES[name];
    const bar = barLength(patch.bpm);
    return {
      ...rest,
      id: name,
      bpm: patch.bpm,
      favorite,
      markers: markers.map(([at, label], n) => ({ id: `${name}-${n}`, time: at * bar, label })),
      source: { kind: 'synth', patch: name },
      duration: patchDuration(patch),
      loop: loopBars ? { a: loopBars[0] * bar, b: loopBars[1] * bar } : { a: null, b: null },
      addedAt: now - i * DAY * 3,
    };
  });
}

export function seedCrates(): Crate[] {
  const now = Date.now();
  return [
    { id: 'crate-warmup', name: 'Warm-up set', trackIds: ['kiosk-dub', 'corner-store-halo', 'glasshouse-4am'], createdAt: now - 2 },
    { id: 'crate-flip', name: 'Samples to flip', trackIds: ['ninety-second-summer', 'slow-elevator'], createdAt: now - 1 },
  ];
}
