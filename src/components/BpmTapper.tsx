import { useEffect, useRef, useState } from 'react';
import { TOUCH } from '../lib/device';

interface BpmTapperProps {
  /** Tempo saved on the track. */
  bpm: number | null;
  onSave: (bpm: number) => void;
}

/** A gap longer than this starts a new count. */
const RESET_MS = 2500;

export function BpmTapper({ bpm, onSave }: BpmTapperProps) {
  const [taps, setTaps] = useState<number[]>([]);
  const button = useRef<HTMLButtonElement>(null);

  const tap = (at: number) => setTaps((prev) => (prev.length && at - prev[prev.length - 1] > RESET_MS ? [at] : [...prev, at].slice(-16)));

  // Averaging first to last smooths out uneven taps.
  const tapped = taps.length >= 2 ? Math.round((60000 * (taps.length - 1)) / (taps[taps.length - 1] - taps[0])) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key.toLowerCase() !== 't' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el.closest('input, textarea, select') || document.querySelector('dialog[open]')) return;
      tap(e.timeStamp);
      button.current?.animate([{ transform: 'scale(0.96)' }, { transform: 'scale(1)' }], 120);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const hint = taps.length === 0 ? (TOUCH ? 'Tap on the beat.' : 'Tap on the beat, or press T.') : taps.length < 4 ? 'Keep going.' : `Averaged over ${taps.length} taps.`;

  return (
    <div className="flex items-center gap-4">
      <button
        ref={button}
        type="button"
        onPointerDown={(e) => e.button === 0 && tap(e.timeStamp)}
        // Keyboard presses arrive as clicks with no pointer detail.
        onClick={(e) => e.detail === 0 && tap(e.timeStamp)}
        className="flex size-20 shrink-0 touch-manipulation pointer-coarse:size-28 flex-col items-center justify-center rounded-full border border-edge bg-raised transition-transform select-none hover:border-amber active:scale-95"
      >
        <span className="font-mono text-xl leading-none font-semibold" aria-live="polite">{tapped ?? 'Tap'}</span>
        {tapped !== null && <span className="mt-1 text-[11px] text-muted">BPM</span>}
      </button>
      <div className="min-w-0 space-y-2">
        <p className="text-muted">{hint}</p>
        {taps.length >= 4 && tapped !== null && (
          <div className="flex flex-wrap gap-2">
            {tapped === bpm ? (
              <span className="text-xs">Matches the saved tempo.</span>
            ) : (
              <button type="button" className="btn px-2.5 py-1.5 text-xs" onClick={() => onSave(tapped)}>
                Save {tapped} BPM
              </button>
            )}
            <button type="button" className="btn btn-quiet px-2 py-1.5 text-xs" onClick={() => setTaps([])}>
              Start over
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
