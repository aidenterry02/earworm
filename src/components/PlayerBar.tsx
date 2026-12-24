import { Gauge, Loader, Pause, Play, Repeat, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import { useRef, type CSSProperties } from 'react';
import { mockPeaks } from '../data/waveforms';
import { RATES, type Player } from '../hooks/useAudioPlayer';
import { formatTime, formatTimeFine } from '../lib/format';
import { Clock } from './Clock';
import { Sleeve } from './Sleeve';
import { IconButton } from './ui';
import { Waveform } from './Waveform';

export interface PlayerBarProps {
  player: Player;
  /** Plays the first track on screen. Used when nothing is loaded yet. */
  onStart: () => void;
  onOpenTrack: (id: string) => void;
}

export const FLAT: number[] = Array(100).fill(6);

export function PlayerError({ player }: { player: Player }) {
  const { track } = player;
  return (
    <div role="alert" className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <p className="min-w-0 flex-1 basis-72">
        <span className="font-medium">Can’t play “{track?.title}”.</span> <span className="text-muted">{player.error}</span>
      </p>
      <div className="flex gap-2">
        <button type="button" className="btn py-1.5" onClick={player.toggle}>Try again</button>
        <button type="button" className="btn btn-quiet py-1.5" onClick={() => track && void player.play(track.id, { sketch: true })}>
          Play a drone in its key
        </button>
      </div>
    </div>
  );
}

export function PlayerBar({ player, onStart, onOpenTrack }: PlayerBarProps) {
  const { track, status, loopOn, volume, rate, duration } = player;
  const playing = status === 'playing';
  const loading = status === 'loading';
  const beforeMute = useRef(0.8);
  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const loop = track?.loop ?? { a: null, b: null };
  const canLoop = track !== null && duration > 0 && status !== 'error';

  const flag = (end: 'a' | 'b') => {
    const at = loop[end];
    const name = end === 'a' ? 'start' : 'end';
    return (
      <button
        type="button"
        disabled={!canLoop}
        onClick={() => player.markLoop(end)}
        aria-label={`Set loop ${name} at the current time${at !== null ? `. Now ${formatTimeFine(at)}` : ''}`}
        title={`Set loop ${name} here (${end === 'a' ? '[' : ']'})`}
        className="flex h-8 items-center gap-1.5 rounded px-2 pointer-coarse:h-11 font-mono text-xs transition-colors hover:bg-edge disabled:pointer-events-none"
      >
        <span className={`font-bold ${at !== null && loopOn ? 'text-ember' : 'text-ink'}`}>{end.toUpperCase()}</span>
        <span className="w-12 text-left text-muted">{at !== null ? formatTimeFine(at) : '–:––.–'}</span>
      </button>
    );
  };

  return (
    <section aria-label="Player" className="z-20 shrink-0 border-t border-line bg-card px-3 pt-2.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:px-4">
      {status === 'error' ? (
        <PlayerError player={player} />
      ) : (
        <div className="flex items-center gap-3 font-mono text-xs">
          <Clock getTime={player.getTime} playing={playing} className="w-10 text-right" />
          <Waveform
            className={`h-13 flex-1 ${loading ? 'animate-pulse' : ''}`}
            label="Position"
            peaks={track ? (player.peaks ?? track.peaks ?? mockPeaks(track)) : FLAT}
            duration={track ? duration : 0}
            getTime={player.getTime}
            getLevel={player.getLevel}
            playing={playing}
            onSeek={player.seek}
            markers={track && !player.sketch ? track.markers : undefined}
            loop={track?.loop}
            loopOn={loopOn}
            onLoopChange={player.setLoop}
          />
          <span className="w-10 text-muted">{formatTime(track ? duration : 0)}</span>
        </div>
      )}

      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-3">
          {track ? (
            <button type="button" onClick={() => onOpenTrack(track.id)} title="Open track details" className="flex min-w-0 items-center gap-3 text-left">
              <Sleeve seed={track.id} className="size-10 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{track.title}</span>
                <span className="block truncate text-xs text-muted">{player.sketch ? 'Drone preview, not the real audio' : track.artist}</span>
              </span>
            </button>
          ) : (
            <p className="text-muted">Nothing on the platter yet.</p>
          )}
        </div>

        <div className="flex items-center gap-1">
          <IconButton label="Previous" disabled={!track} onClick={player.previous}>
            <SkipBack size={18} fill="currentColor" />
          </IconButton>
          <button
            type="button"
            disabled={loading}
            onClick={track ? player.toggle : onStart}
            aria-label={playing ? 'Pause' : loading ? 'Loading' : 'Play'}
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
            className="flex size-10 items-center justify-center rounded-full bg-amber text-vinyl transition-colors hover:bg-amber-400"
          >
            {loading ? <Loader size={18} className="animate-spin" /> : playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-px" />}
          </button>
          <IconButton label="Next" disabled={!track} onClick={player.next}>
            <SkipForward size={18} fill="currentColor" />
          </IconButton>
        </div>

        <div className="col-span-2 flex items-center justify-between gap-3 lg:col-span-1 lg:justify-end">
          <div role="group" aria-label="A-B loop" className={`flex items-center rounded-md border border-edge ${canLoop ? '' : 'opacity-50'}`}>
            <IconButton label={loopOn ? 'Loop on (L)' : 'Loop off (L)'} active={loopOn} tone="ember" disabled={!canLoop} onClick={player.toggleLoop}>
              <Repeat size={16} />
            </IconButton>
            {flag('a')}
            {flag('b')}
            <IconButton label="Clear loop points" disabled={!canLoop || (loop.a === null && loop.b === null)} onClick={player.clearLoop} className="size-7">
              <X size={14} />
            </IconButton>
          </div>

          <label className="flex items-center gap-1.5 text-muted" title="Playback speed. Pitch follows, like a turntable.">
            <Gauge size={16} aria-hidden="true" />
            <select aria-label="Playback speed" value={rate} onChange={(e) => player.setRate(Number(e.target.value))} className="h-8 rounded-md border border-edge bg-card px-1.5 pointer-coarse:h-11 font-mono text-xs text-ink">
              {RATES.map((r) => (
                <option key={r} value={r}>{r}x</option>
              ))}
            </select>
          </label>

          <div className="hidden items-center gap-1 sm:flex">
            <IconButton
              label={volume === 0 ? 'Unmute' : 'Mute'}
              onClick={() => {
                if (volume > 0) beforeMute.current = volume;
                player.setVolume(volume > 0 ? 0 : beforeMute.current);
              }}
            >
              <VolumeIcon size={18} />
            </IconButton>
            <input
              type="range"
              className="fader w-20!"
              style={{ '--fill': `${volume * 100}%` } as CSSProperties}
              min={0}
              max={1}
              step={0.01}
              value={volume}
              aria-label="Volume"
              onChange={(e) => player.setVolume(Number(e.target.value))}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
