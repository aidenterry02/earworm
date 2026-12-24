import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { MIN_LOOP } from '../hooks/useAudioPlayer';
import { clamp, formatTime, formatTimeFine } from '../lib/format';
import type { LoopPoints, TimestampMarker } from '../types';

interface WaveformProps {
  peaks: number[];
  duration: number;
  getTime: () => number;
  /** Loudness right now, 0-1. Bars at the playhead move with it. */
  getLevel?: () => number;
  /** Redraw every frame. */
  playing: boolean;
  onSeek: (time: number) => void;
  label: string;
  markers?: TimestampMarker[];
  loop?: LoopPoints;
  loopOn?: boolean;
  /** Makes the A and B flags draggable. */
  onLoopChange?: (loop: LoopPoints) => void;
  className?: string;
}

const BAR = 2;
const GAP = 1;

export function Waveform({ peaks, duration, getTime, getLevel, playing, onSeek, label, markers = [], loop, loopOn = false, onLoopChange, className = 'h-14' }: WaveformProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const { clientWidth: w, clientHeight: h } = el;
    const dpr = window.devicePixelRatio || 1;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const time = getTime();
    const head = duration ? (time / duration) * w : 0;
    const level = getLevel?.() ?? 0;
    const a = loop?.a != null && duration ? (loop.a / duration) * w : null;
    const b = loop?.b != null && duration ? (loop.b / duration) * w : null;
    if (a !== null && b !== null) {
      ctx.fillStyle = loopOn ? 'rgba(242,112,29,0.2)' : 'rgba(161,161,170,0.1)';
      ctx.fillRect(a, 0, b - a, h);
    }

    const count = Math.max(1, Math.floor(w / (BAR + GAP)));
    const base = h * 0.68;
    for (let i = 0; i < count; i++) {
      const x = i * (BAR + GAP);
      const from = Math.floor((i / count) * peaks.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / count) * peaks.length));
      let peak = 0;
      for (let j = from; j < to; j++) peak = Math.max(peak, peaks[j] ?? 0);
      const near = Math.max(0, 1 - Math.abs(x - head) / 26);
      const size = clamp((peak / 100) * (1 + (level - 0.35) * near * 0.9), 0.03, 1);
      const outside = loopOn && a !== null && b !== null && (x < a - BAR || x > b);
      const played = x < head;
      ctx.fillStyle = played ? '#F59E0B' : '#71717A';
      ctx.globalAlpha = outside ? 0.3 : 1;
      ctx.fillRect(x, base - size * base, BAR, size * base);
      // Shorter, dimmer reflection below the line
      ctx.globalAlpha *= 0.4;
      ctx.fillRect(x, base + 1, BAR, size * (h - base - 1) * 0.8);
    }
    ctx.globalAlpha = 1;
    if (duration && time > 0) {
      ctx.fillStyle = '#F4F4F5';
      ctx.fillRect(clamp(head, 0, w - 1.5), 0, 1.5, h);
    }
    if (box.current) {
      box.current.setAttribute('aria-valuenow', String(Math.round(time)));
      box.current.setAttribute('aria-valuetext', `${formatTime(time)} of ${formatTime(duration)}`);
    }
  }, [peaks, duration, getTime, getLevel, loop?.a, loop?.b, loopOn]);

  // No dependency list: a paused waveform redraws whenever its parent renders, for example after a seek.
  useEffect(() => {
    if (!playing) draw();
  });

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      draw();
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing, draw]);

  useEffect(() => {
    const observer = new ResizeObserver(draw);
    if (canvas.current) observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [draw]);

  const timeAt = (clientX: number) => {
    const rect = box.current!.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width, 0, 1) * duration;
  };

  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    if (duration) onSeek(timeAt(e.clientX));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const jump = { ArrowLeft: -5, ArrowRight: 5, PageDown: -15, PageUp: 15 }[e.key];
    if (jump === undefined && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    e.stopPropagation();
    if (jump !== undefined) onSeek(clamp(getTime() + jump, 0, duration));
    else onSeek(e.key === 'Home' ? 0 : duration);
  };

  const moveFlag = (end: 'a' | 'b', time: number) => {
    if (!loop || !onLoopChange) return;
    const lo = end === 'b' && loop.a !== null ? loop.a + MIN_LOOP : 0;
    const hi = end === 'a' && loop.b !== null ? loop.b - MIN_LOOP : duration;
    onLoopChange({ ...loop, [end]: clamp(time, lo, hi) });
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={box}
        role="slider"
        tabIndex={duration ? 0 : -1}
        aria-label={label}
        aria-disabled={!duration}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={0}
        className={`absolute inset-0 touch-none rounded-sm ${duration ? 'cursor-pointer' : ''}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          scrub(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && scrub(e)}
        onKeyDown={onKeyDown}
      >
        <canvas ref={canvas} className="size-full" />
      </div>

      {duration > 0 &&
        markers.map((m) => (
          <button
            key={m.id}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            title={`${formatTime(m.time)}  ${m.label}`}
            onClick={() => onSeek(m.time)}
            className="absolute -bottom-1.5 flex h-3 w-3 -translate-x-1/2 items-end justify-center"
            style={{ left: `${clamp((m.time / duration) * 100, 0, 100)}%` }}
          >
            <span className="size-1.5 rotate-45 bg-ink" />
          </button>
        ))}

      {duration > 0 &&
        loop &&
        (['a', 'b'] as const).map((end) => {
          const at = loop[end];
          if (at === null) return null;
          return (
            <div
              key={end}
              role="slider"
              tabIndex={0}
              aria-label={end === 'a' ? 'Loop start' : 'Loop end'}
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(at)}
              aria-valuetext={formatTimeFine(at)}
              title={`${end === 'a' ? 'Loop start' : 'Loop end'} ${formatTimeFine(at)}. Drag to move.`}
              className="absolute inset-y-0 z-10 w-0 cursor-ew-resize touch-none"
              style={{ left: `${clamp((at / duration) * 100, 0, 100)}%` }}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && moveFlag(end, timeAt(e.clientX))}
              onKeyDown={(e) => {
                const nudge = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key];
                if (nudge === undefined) return;
                e.preventDefault();
                e.stopPropagation();
                moveFlag(end, at + nudge);
              }}
            >
              {/* Reaches outward, so the two handles of a short loop stay apart under a thumb. */}
              <span className={`absolute -top-1 hidden h-9 w-11 pointer-coarse:block ${end === 'a' ? '-left-7' : '-right-7'}`} />
              <span className={`absolute inset-y-0 w-px ${loopOn ? 'bg-ember' : 'bg-muted'}`} />
              <span
                className={`absolute top-0 flex h-4 w-4 items-center justify-center font-mono text-[10px] font-bold text-vinyl ${loopOn ? 'bg-ember' : 'bg-muted'} ${
                  end === 'a' ? 'left-0 rounded-r-sm' : 'right-0 rounded-l-sm'
                }`}
              >
                {end.toUpperCase()}
              </span>
            </div>
          );
        })}
    </div>
  );
}
