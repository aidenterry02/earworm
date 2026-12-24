import { ChevronDown, ChevronUp, Loader, Minus, Pause, Play, Plus, Repeat, SkipBack, SkipForward, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { mockPeaks } from '../data/waveforms';
import { MIN_LOOP, RATES } from '../hooks/useAudioPlayer';
import { useBackButton } from '../hooks/useBackButton';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { clamp, formatTime, formatTimeFine } from '../lib/format';
import { Clock } from './Clock';
import { FLAT, PlayerError, type PlayerBarProps } from './PlayerBar';
import { Sleeve } from './Sleeve';
import { IconButton } from './ui';
import { Waveform } from './Waveform';

const NUDGE = 0.1;

/** Thin line along the top of the small player. */
function Progress({ getTime, duration, playing }: { getTime: () => number; duration: number; playing: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = () => {
      if (bar.current) bar.current.style.transform = `scaleX(${duration ? clamp(getTime() / duration, 0, 1) : 0})`;
    };
    draw();
    if (!playing) return;
    const id = window.setInterval(draw, 250);
    return () => window.clearInterval(id);
  });
  return (
    <div aria-hidden="true" className="absolute inset-x-0 -top-px h-0.5 bg-line">
      <div ref={bar} className="h-full origin-left bg-amber" />
    </div>
  );
}

/** The player on a phone: one row while browsing, opened up for scrubbing, looping and speed. */
export function PhonePlayer({ player, onStart, onOpenTrack }: PlayerBarProps) {
  const [open, setOpen] = useLocalStorage('earworm.playerOpen', () => false);
  const { track, status, loopOn, rate, duration } = player;
  const playing = status === 'playing';
  const loading = status === 'loading';
  const failed = status === 'error';
  const expanded = open && track !== null && !failed;
  useBackButton(expanded, () => setOpen(false));

  const loop = track?.loop ?? { a: null, b: null };
  const canLoop = track !== null && duration > 0;

  const playButton = (big: boolean) => (
    <button
      type="button"
      disabled={loading}
      onClick={track ? player.toggle : onStart}
      aria-label={playing ? 'Pause' : loading ? 'Loading' : 'Play'}
      className={`flex shrink-0 items-center justify-center rounded-full bg-amber text-vinyl ${big ? 'size-14' : 'size-11'}`}
    >
      {loading ? <Loader size={big ? 24 : 20} className="animate-spin" /> : playing ? <Pause size={big ? 24 : 20} fill="currentColor" /> : <Play size={big ? 24 : 20} fill="currentColor" className="translate-x-px" />}
    </button>
  );

  const nudge = (end: 'a' | 'b', by: number) => {
    const at = loop[end];
    if (at === null) return;
    const lo = end === 'b' && loop.a !== null ? loop.a + MIN_LOOP : 0;
    const hi = end === 'a' && loop.b !== null ? loop.b - MIN_LOOP : duration;
    player.setLoop({ ...loop, [end]: clamp(at + by, lo, hi) });
  };

  const point = (end: 'a' | 'b') => {
    const at = loop[end];
    const name = end === 'a' ? 'start' : 'end';
    const step = (by: number) => (
      <button type="button" disabled={at === null} onClick={() => nudge(end, by)} aria-label={`Move loop ${name} ${by < 0 ? 'earlier' : 'later'}`} className="flex w-11 shrink-0 items-center justify-center text-muted active:bg-edge disabled:opacity-35">
        {by < 0 ? <Minus size={16} /> : <Plus size={16} />}
      </button>
    );
    return (
      <div role="group" aria-label={`Loop ${name}`} className="flex h-12 min-w-0 flex-1 overflow-hidden rounded-md border border-edge">
        {step(-NUDGE)}
        <button
          type="button"
          onClick={() => player.markLoop(end)}
          aria-label={`Set loop ${name} at the current time${at !== null ? `. Now ${formatTimeFine(at)}` : ''}`}
          className="flex min-w-0 flex-1 flex-col items-center justify-center border-x border-line font-mono text-xs leading-tight active:bg-edge"
        >
          <span className={`font-bold ${at !== null && loopOn ? 'text-ember' : 'text-ink'}`}>{at !== null ? end.toUpperCase() : `Set ${end.toUpperCase()}`}</span>
          {at !== null && <span className="text-muted">{formatTimeFine(at)}</span>}
        </button>
        {step(NUDGE)}
      </div>
    );
  };

  return (
    <section aria-label="Player" className={`relative z-20 shrink-0 border-t border-line bg-card px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] ${expanded ? 'max-h-[80dvh] overflow-y-auto' : ''}`}>
      {!expanded && <Progress getTime={player.getTime} duration={track ? duration : 0} playing={playing} />}
      {failed && <div className="mb-2"><PlayerError player={player} /></div>}

      <div className="flex items-center gap-1">
        {track ? (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenTrack(track.id);
            }}
            className="mr-auto flex min-w-0 items-center gap-3 text-left"
          >
            <Sleeve seed={track.id} className="size-11 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate font-medium">{track.title}</span>
              <span className="block truncate text-xs text-muted">{player.sketch ? 'Drone preview, not the real audio' : track.artist}</span>
            </span>
          </button>
        ) : (
          <p className="mr-auto text-muted">Nothing on the platter yet.</p>
        )}
        {!expanded && !failed && (
          <>
            {playButton(false)}
            {track && (
              <IconButton label="Next" onClick={player.next}>
                <SkipForward size={20} fill="currentColor" />
              </IconButton>
            )}
          </>
        )}
        {track && !failed && (
          <IconButton label={expanded ? 'Show less' : 'Show waveform, loop and speed'} aria-expanded={expanded} onClick={() => setOpen(!open)}>
            {expanded ? <ChevronDown size={22} /> : <ChevronUp size={22} />}
          </IconButton>
        )}
      </div>

      {expanded && (
        <>
          <Waveform
            className={`mt-3 h-20 ${loading ? 'animate-pulse' : ''}`}
            label="Position"
            peaks={player.peaks ?? track.peaks ?? (track ? mockPeaks(track) : FLAT)}
            duration={duration}
            getTime={player.getTime}
            getLevel={player.getLevel}
            playing={playing}
            onSeek={player.seek}
            markers={player.sketch ? undefined : track.markers}
            loop={track.loop}
            loopOn={loopOn}
            onLoopChange={player.setLoop}
          />
          <div className="mt-3 flex items-center justify-between font-mono text-xs">
            <Clock getTime={player.getTime} playing={playing} className="w-12" />
            <div className="flex items-center gap-4">
              <IconButton label="Previous" onClick={player.previous}>
                <SkipBack size={22} fill="currentColor" />
              </IconButton>
              {playButton(true)}
              <IconButton label="Next" onClick={player.next}>
                <SkipForward size={22} fill="currentColor" />
              </IconButton>
            </div>
            <span className="w-12 text-right text-muted">{formatTime(duration)}</span>
          </div>

          <fieldset disabled={!canLoop} className="mt-3 min-w-0">
            <div className="flex items-center gap-2">
              <button type="button" aria-pressed={loopOn} onClick={player.toggleLoop} className={`btn ${loopOn ? 'border-ember text-ember' : ''}`}>
                <Repeat size={16} /> {loopOn ? 'Looping' : 'Loop'}
              </button>
              {(loop.a !== null || loop.b !== null) && (
                <IconButton label="Clear loop points" onClick={player.clearLoop}>
                  <X size={16} />
                </IconButton>
              )}
              <div role="group" aria-label="Playback speed" className="ml-auto flex overflow-hidden rounded-md border border-edge font-mono text-xs">
                {RATES.map((r) => (
                  <button key={r} type="button" aria-pressed={rate === r} onClick={() => player.setRate(r)} className={`h-11 px-3 ${rate === r ? 'bg-raised font-bold text-ink' : 'text-muted'}`}>
                    {r}x
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              {point('a')}
              {point('b')}
            </div>
          </fieldset>
        </>
      )}
    </section>
  );
}
