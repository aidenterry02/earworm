const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export const ALL_KEYS: string[] = NOTES.flatMap((n) => [`${n} major`, `${n} minor`]);

/** Pitch class (0 = C) and mode of a key name such as "C♯ minor". */
export function parseKey(key: string): { root: number; minor: boolean } | null {
  const [note, mode] = key.split(' ');
  const root = NOTES.indexOf(note);
  return root < 0 ? null : { root, minor: mode === 'minor' };
}

/** Camelot wheel code DJs use for harmonic mixing, e.g. "A minor" -> "8A". */
export function camelot(key: string): string {
  const k = parseKey(key);
  if (!k) return '';
  const relativeMajor = k.minor ? (k.root + 3) % 12 : k.root;
  const number = ((relativeMajor * 7 + 7) % 12) + 1;
  return `${number}${k.minor ? 'A' : 'B'}`;
}

/** "C♯ minor" -> "C♯m", for tight spots. */
export const shortKey = (key: string) => key.replace(' minor', 'm').replace(' major', '');
