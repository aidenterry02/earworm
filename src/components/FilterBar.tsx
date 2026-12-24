import type { CSSProperties } from 'react';
import { BPM_MAX, BPM_MIN, activeFilterCount, bpmIsFiltered, matches } from '../lib/filter';
import { ALL_KEYS, camelot } from '../lib/keys';
import type { Filters, Track } from '../types';
import { Chip } from './ui';

interface FilterBarProps {
  /** Every track in the current view, before filtering. */
  tracks: Track[];
  filters: Filters;
  onChange: (filters: Filters) => void;
}

const flip = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function FilterBar({ tracks, filters, onChange }: FilterBarProps) {
  const { moods, keys, bpm } = filters;
  const allMoods = [...new Set([...tracks.flatMap((t) => t.moods), ...moods])].sort();
  const allKeys = ALL_KEYS.filter((k) => keys.includes(k) || tracks.some((t) => t.key === k));
  // A choice is only offered when it would leave something to look at.
  const moodWorks = (m: string) => tracks.some((t) => matches(t, { ...filters, moods: [...moods, m] }));
  const keyWorks = (k: string) => tracks.some((t) => t.key === k && matches(t, { ...filters, keys: [] }));

  const percent = (v: number) => ((v - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100;
  const bpmLabel = !bpmIsFiltered(bpm) ? 'Any' : `${bpm[0]} to ${bpm[1]}${bpm[1] === BPM_MAX ? '+' : ''}`;

  return (
    <div className="grid gap-x-8 gap-y-3 border-b border-line pb-4 text-xs md:grid-cols-[3rem_minmax(0,1fr)]">
      <span className="text-muted md:pt-1.5" id="filter-mood">Mood</span>
      <div role="group" aria-labelledby="filter-mood" className="flex flex-wrap gap-1.5">
        {allMoods.map((m) => (
          <Chip key={m} on={moods.includes(m)} disabled={!moods.includes(m) && !moodWorks(m)} onClick={() => onChange({ ...filters, moods: flip(moods, m) })}>
            {m}
          </Chip>
        ))}
      </div>

      <span className="text-muted md:pt-1.5" id="filter-key">Key</span>
      <div role="group" aria-labelledby="filter-key" className="flex flex-wrap gap-1.5">
        {allKeys.map((k) => (
          <Chip key={k} mono on={keys.includes(k)} disabled={!keys.includes(k) && !keyWorks(k)} onClick={() => onChange({ ...filters, keys: flip(keys, k) })}>
            {k} <span className="opacity-60">{camelot(k)}</span>
          </Chip>
        ))}
      </div>

      <span className="text-muted md:pt-1">BPM</span>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="relative h-5 w-full max-w-72 pointer-coarse:h-11">
          <div
            className="absolute top-1/2 right-0 left-0 h-[3px] -translate-y-1/2 rounded bg-edge"
            style={{ '--lo': `${percent(bpm[0])}%`, '--hi': `${percent(bpm[1])}%`, background: 'linear-gradient(to right, var(--color-edge) var(--lo), var(--color-amber) var(--lo) var(--hi), var(--color-edge) var(--hi))' } as CSSProperties}
          />
          <input
            type="range"
            className="fader fader-pair"
            // Keeps this thumb reachable when both sit at the top of the range.
            style={{ zIndex: bpm[0] > (BPM_MIN + BPM_MAX) / 2 ? 2 : 1 }}
            min={BPM_MIN}
            max={BPM_MAX}
            value={bpm[0]}
            aria-label="Slowest BPM"
            onChange={(e) => onChange({ ...filters, bpm: [Math.min(Number(e.target.value), bpm[1]), bpm[1]] })}
          />
          <input
            type="range"
            className="fader fader-pair"
            style={{ zIndex: 1 }}
            min={BPM_MIN}
            max={BPM_MAX}
            value={bpm[1]}
            aria-label="Fastest BPM"
            onChange={(e) => onChange({ ...filters, bpm: [bpm[0], Math.max(Number(e.target.value), bpm[0])] })}
          />
        </div>
        <span className="min-w-20 font-mono">{bpmLabel}</span>
        {activeFilterCount(filters) > 0 && (
          <button type="button" className="text-muted underline underline-offset-4 hover:text-ink pointer-coarse:min-h-11" onClick={() => onChange({ ...filters, moods: [], keys: [], bpm: [BPM_MIN, BPM_MAX] })}>
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
