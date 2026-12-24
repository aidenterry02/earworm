import type { Filters, Track } from '../types';
import { camelot } from './keys';

export const BPM_MIN = 50;
export const BPM_MAX = 200;
export const NO_FILTERS: Filters = { query: '', moods: [], keys: [], bpm: [BPM_MIN, BPM_MAX] };

export const bpmIsFiltered = ([lo, hi]: Filters['bpm']) => lo > BPM_MIN || hi < BPM_MAX;
export const activeFilterCount = (f: Filters) => f.moods.length + f.keys.length + (bpmIsFiltered(f.bpm) ? 1 : 0);

/**
 * Words must all appear somewhere; moods must all match; any selected key matches.
 * The ends of the BPM range are open, so 200 means "200 and up".
 */
export function matches(track: Track, f: Filters): boolean {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) {
    const text = [track.title, track.artist, track.album, track.genre, track.key, camelot(track.key), track.bpm, track.year, track.moods.join(' '), track.notes, ...track.markers.map((m) => m.label)]
      .join(' ')
      .toLowerCase();
    if (!words.every((w) => text.includes(w))) return false;
  }
  if (!f.moods.every((m) => track.moods.includes(m))) return false;
  if (f.keys.length && !f.keys.includes(track.key)) return false;
  if (bpmIsFiltered(f.bpm)) {
    if (track.bpm === null) return false;
    if (f.bpm[0] > BPM_MIN && track.bpm < f.bpm[0]) return false;
    if (f.bpm[1] < BPM_MAX && track.bpm > f.bpm[1]) return false;
  }
  return true;
}
