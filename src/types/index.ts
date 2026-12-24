/** Where a track's sound comes from. */
export type AudioSource =
  /** Rendered in the browser. `patch` names a built-in arrangement; without it, a drone in the track's key plays. */
  | { kind: 'synth'; patch?: string }
  /** An uploaded file, stored as a blob in IndexedDB. */
  | { kind: 'file'; blobId: string; fileName: string }
  | { kind: 'url'; url: string };

export interface TimestampMarker {
  id: string;
  /** Position in seconds. */
  time: number;
  label: string;
}

/** A-B loop points in seconds. Either end can be waiting to be set. */
export interface LoopPoints {
  a: number | null;
  b: number | null;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number | null;
  genre: string;
  bpm: number | null;
  /** For example "D minor". Empty when unknown. */
  key: string;
  moods: string[];
  /** Producer notes, in markdown-lite. */
  notes: string;
  markers: TimestampMarker[];
  source: AudioSource;
  /** Length in seconds, or 0 until the audio has been read once. */
  duration: number;
  /** Measured waveform, 0-100 per bar. Missing until the audio has been decoded once. */
  peaks?: number[];
  loop: LoopPoints;
  favorite: boolean;
  addedAt: number;
}

export interface Crate {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
}

export type View = { kind: 'all' } | { kind: 'pinned' } | { kind: 'crate'; id: string };

export type Layout = 'grid' | 'list';

export interface Filters {
  query: string;
  moods: string[];
  keys: string[];
  bpm: [number, number];
}
