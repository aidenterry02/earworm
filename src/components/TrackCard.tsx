import { Loader, Pause, Pin, Play } from 'lucide-react';
import type { DragEvent, ReactNode } from 'react';
import { TOUCH } from '../lib/device';
import { formatTime } from '../lib/format';
import { camelot, shortKey } from '../lib/keys';
import type { Layout, Track } from '../types';
import { Disc, Sleeve } from './Sleeve';
import { IconButton } from './ui';

export const TRACK_DRAG = 'application/x-earworm-track';

interface TrackCardProps {
  track: Track;
  layout: Layout;
  /** Loaded in the player, whether or not it is playing. */
  current: boolean;
  playing: boolean;
  loading: boolean;
  /** Open in the detail panel. */
  selected: boolean;
  onOpen: () => void;
  onPlay: () => void;
  onPin: () => void;
  crateMenu: ReactNode;
}

export function TrackCard(props: TrackCardProps) {
  const { track, current, playing, loading, selected, layout, onOpen, onPlay, onPin, crateMenu } = props;

  const drag = {
    // On touch screens a long press would start a drag with nowhere to drop.
    draggable: !TOUCH,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(TRACK_DRAG, track.id);
      e.dataTransfer.effectAllowed = 'copy';
    },
  };
  const Icon = loading ? Loader : playing ? Pause : Play;
  const playLabel = `${playing ? 'Pause' : 'Play'} ${track.title}`;
  const pin = (
    <IconButton label={track.favorite ? `Unpin ${track.title}` : `Pin ${track.title}`} active={track.favorite} onClick={onPin} className="relative z-10">
      <Pin size={16} fill={track.favorite ? 'currentColor' : 'none'} />
    </IconButton>
  );
  // The title is the real button; its ::after stretches over the card so a click anywhere opens the track.
  const title = (
    <button type="button" onClick={onOpen} title={track.title} className={`block max-w-full truncate text-left font-semibold after:absolute after:inset-0 after:content-[''] ${current ? 'text-amber' : 'text-ink'}`}>
      {track.title}
    </button>
  );

  if (layout === 'list') {
    return (
      <li {...drag} className={`group relative grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-2 py-2 transition-colors hover:bg-card md:grid-cols-[2.5rem_minmax(0,2fr)_minmax(0,1.6fr)_3.5rem_5.5rem_3rem_auto] ${selected ? 'bg-card' : ''}`}>
        <button type="button" onClick={onPlay} aria-label={playLabel} title={playLabel} className="relative z-10 size-10">
          <Sleeve seed={track.id} className="size-10" />
          <span className={`absolute inset-0 flex items-center justify-center bg-black/60 text-ink transition-opacity ${current ? 'opacity-100' : 'opacity-0 pointer-coarse:opacity-100 pointer-coarse:bg-black/40 group-focus-within:opacity-100 group-hover:opacity-100'}`}>
            <Icon size={16} fill={loading ? 'none' : 'currentColor'} className={loading ? 'animate-spin' : ''} />
          </span>
        </button>
        <div className="min-w-0">
          {title}
          <p className="truncate text-xs text-muted">{track.artist}</p>
        </div>
        <p className="hidden truncate text-xs text-muted md:block">{track.moods.join(', ')}</p>
        <span className="hidden text-right font-mono text-xs md:block">{track.bpm ?? '–'}</span>
        <span className="hidden font-mono text-xs md:block">
          {shortKey(track.key) || '–'} <span className="text-muted">{camelot(track.key)}</span>
        </span>
        <span className="hidden text-right font-mono text-xs text-muted md:block">{track.duration ? formatTime(track.duration) : '–'}</span>
        <div className="relative z-10 flex">
          {pin}
          {crateMenu}
        </div>
      </li>
    );
  }

  return (
    <li
      {...drag}
      className={`group relative flex flex-col rounded-lg border bg-card p-3 transition-colors ${selected ? 'border-amber' : 'border-line hover:border-edge'}`}
    >
      <div className="relative mr-[14%]">
        <Disc
          seed={track.id}
          spinning={playing}
          className={`absolute inset-y-[3%] h-[94%] transition-[right] duration-300 ease-out ${current ? '-right-[15%]' : '-right-[5%] group-hover:-right-[11%]'}`}
        />
        <Sleeve seed={track.id} className="relative w-full shadow-[2px_0_8px_rgb(0_0_0/0.5)]" />
        <button
          type="button"
          onClick={onPlay}
          aria-label={playLabel}
          title={playLabel}
          className={`absolute bottom-2 left-2 z-10 flex size-10 items-center justify-center rounded-full transition-colors pointer-coarse:size-11 ${current ? 'bg-amber text-vinyl' : 'bg-vinyl text-ink hover:bg-amber hover:text-vinyl'}`}
        >
          <Icon size={18} fill={loading ? 'none' : 'currentColor'} className={loading ? 'animate-spin' : playing ? '' : 'translate-x-px'} />
        </button>
      </div>
      <div className="mt-3 min-w-0">
        {title}
        <p className="truncate text-muted">{track.artist}</p>
      </div>
      <p className="mt-2 truncate text-xs text-muted">{track.moods.join(', ') || ' '}</p>
      <div className="mt-auto flex items-center gap-3 pt-2 font-mono text-xs">
        <span className="flex gap-3 whitespace-nowrap max-md:flex-col max-md:gap-1">
          <span>
            {track.bpm ?? '–'} <span className="text-muted">BPM</span>
          </span>
          <span>
            {shortKey(track.key) || '–'} <span className="text-muted">{camelot(track.key)}</span>
          </span>
        </span>
        <span className="-mr-1.5 ml-auto flex pointer-coarse:-mr-3 pointer-coarse:-mb-2">
          {pin}
          <span className="relative z-10">{crateMenu}</span>
        </span>
      </div>
    </li>
  );
}
