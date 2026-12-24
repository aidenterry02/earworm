import { Pause, Pencil, Pin, Play, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { mockPeaks } from '../data/waveforms';
import type { Player } from '../hooks/useAudioPlayer';
import { TOUCH } from '../lib/device';
import { formatTime, parseTime, uid } from '../lib/format';
import { camelot } from '../lib/keys';
import type { Track } from '../types';
import { BpmTapper } from './BpmTapper';
import { Notes } from './Notes';
import { Sleeve } from './Sleeve';
import { IconButton } from './ui';
import { Waveform } from './Waveform';

interface TrackDetailDrawerProps {
  track: Track;
  player: Player;
  onPlay: (at?: number) => void;
  onUpdate: (patch: Partial<Track>) => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
  crateMenu: ReactNode;
}

const zero = () => 0;

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-5">
      <div className="mb-3 flex h-7 items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function TrackDetailDrawer({ track, player, onPlay, onUpdate, onEdit, onDelete, onClose, crateMenu }: TrackDetailDrawerProps) {
  const current = player.trackId === track.id;
  const playing = current && player.status === 'playing';
  const duration = current && player.duration ? player.duration : track.duration;

  const [draft, setDraft] = useState<string | null>(null);
  const [marker, setMarker] = useState<{ time: string; label: string } | null>(null);
  const [markerError, setMarkerError] = useState('');
  const [confirming, setConfirming] = useState(false);

  // Highlights the marker the playhead has most recently passed.
  const [passed, setPassed] = useState<string | null>(null);
  const { getTime } = player;
  useEffect(() => {
    if (!current) {
      setPassed(null);
      return;
    }
    const check = () => {
      const now = getTime() + 0.05;
      setPassed(track.markers.findLast((m) => m.time <= now)?.id ?? null);
    };
    check();
    if (!playing) return;
    const id = window.setInterval(check, 200);
    return () => window.clearInterval(id);
  });

  const seek = (time: number) => {
    if (current && player.status !== 'error') player.seek(time);
    else onPlay(time);
  };
  const jump = (time: number) => {
    seek(time);
    if (current && player.status === 'paused') player.toggle();
  };

  const saveMarker = () => {
    if (!marker) return;
    const time = parseTime(marker.time);
    if (time === null) return setMarkerError('Write the time as minutes and seconds, like 0:42.');
    if (duration && time > duration) return setMarkerError(`This track ends at ${formatTime(duration)}.`);
    if (!marker.label.trim()) return setMarkerError('Say what happens at this moment.');
    onUpdate({ markers: [...track.markers, { id: uid(), time, label: marker.label.trim() }].sort((x, y) => x.time - y.time) });
    setMarker(null);
    setMarkerError('');
  };

  const facts: [string, ReactNode][] = [
    ['BPM', track.bpm ?? '–'],
    ['Key', track.key ? <>{track.key} <span className="text-muted">{camelot(track.key)}</span></> : '–'],
    ['Year', track.year ?? '–'],
    ['Length', duration ? formatTime(duration) : '–'],
  ];

  return (
    <aside aria-label={`Details for ${track.title}`} className="absolute inset-0 z-20 overflow-y-auto border-l border-line bg-card md:left-auto md:w-105 xl:static xl:shrink-0">
      <div className="sticky top-0 z-20 flex h-13 items-center gap-0.5 pointer-coarse:h-14 border-b border-line bg-card pr-3 pl-5">
        <h2 className="mr-auto truncate font-semibold">Anatomy of the Earworm</h2>
        <IconButton label={track.favorite ? 'Unpin' : 'Pin'} active={track.favorite} onClick={() => onUpdate({ favorite: !track.favorite })}>
          <Pin size={16} fill={track.favorite ? 'currentColor' : 'none'} />
        </IconButton>
        {crateMenu}
        <IconButton label="Edit track" onClick={onEdit}>
          <Pencil size={16} />
        </IconButton>
        <IconButton label={TOUCH ? 'Close details' : 'Close details (Esc)'} onClick={onClose}>
          <X size={18} />
        </IconButton>
      </div>

      <div className="flex gap-4 p-5">
        <Sleeve seed={track.id} className="size-28 shrink-0" />
        <div className="flex min-w-0 flex-col">
          <h3 className="text-xl leading-tight font-bold tracking-tight wrap-anywhere">{track.title}</h3>
          <p className="mt-1">{track.artist}</p>
          <p className="text-xs text-muted">{[track.album, track.genre].filter(Boolean).join(', ')}</p>
        </div>
      </div>

      <div className="px-5 pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => (current ? player.toggle() : onPlay())}
            aria-label={playing ? 'Pause' : 'Play'}
            className="flex size-10 shrink-0 items-center justify-center rounded-full pointer-coarse:size-12 bg-amber text-vinyl hover:bg-amber-400"
          >
            {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-px" />}
          </button>
          <Waveform
            className="h-16 flex-1"
            label={`Position in ${track.title}`}
            peaks={(current && player.peaks) || track.peaks || mockPeaks(track)}
            duration={duration}
            getTime={current ? player.getTime : zero}
            getLevel={current ? player.getLevel : undefined}
            playing={playing}
            onSeek={seek}
            markers={track.markers}
            loop={track.loop}
            loopOn={current && player.loopOn}
            onLoopChange={(loop) => onUpdate({ loop })}
          />
        </div>
        {current && player.status === 'error' && <p role="alert" className="mt-3 text-xs text-red-300">{player.error}</p>}
        <dl className="mt-5 grid grid-cols-[3fr_6fr_3fr_3fr] gap-3 max-md:grid-cols-[auto_1fr_auto_auto] max-md:gap-5 font-mono text-sm">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt className="font-sans text-xs text-muted">{name}</dt>
              <dd className="mt-0.5">{value}</dd>
            </div>
          ))}
        </dl>
        {track.moods.length > 0 && (
          <ul aria-label="Moods" className="mt-4 flex flex-wrap gap-1.5">
            {track.moods.map((m) => (
              <li key={m} className="rounded-full border border-edge px-2.5 py-1 text-xs text-muted">{m}</li>
            ))}
          </ul>
        )}
      </div>

      <Section
        title="Producer notes"
        action={
          draft === null && (
            <button type="button" className="btn btn-quiet px-2 py-1 text-xs" onClick={() => setDraft(track.notes)}>
              {track.notes ? 'Edit notes' : 'Write notes'}
            </button>
          )
        }
      >
        {draft !== null ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdate({ notes: draft.trim() });
              setDraft(null);
            }}
          >
            <textarea autoFocus className="field min-h-48 leading-relaxed" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Producer notes" />
            <p className="mt-1.5 text-xs text-muted">**bold**, *italic*, and “- ” at the start of a line for a list.</p>
            <div className="mt-3 flex gap-2">
              <button type="submit" className="btn btn-primary py-1.5">Save notes</button>
              <button type="button" className="btn btn-quiet py-1.5" onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </form>
        ) : track.notes ? (
          <Notes text={track.notes} />
        ) : (
          <p className="text-muted">Why does this one stick? The chords, the drum pocket, where the sample came from.</p>
        )}
      </Section>

      <Section
        title="Markers"
        action={
          !marker && (
            <button type="button" className="btn btn-quiet px-2 py-1 text-xs" onClick={() => setMarker({ time: formatTime(current ? player.getTime() : 0), label: '' })}>
              <Plus size={14} /> Mark this moment
            </button>
          )
        }
      >
        {marker && (
          <form
            className="mb-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMarker();
            }}
          >
            <div className="flex gap-2">
              <input className="field w-18 shrink-0 px-2 text-center font-mono" value={marker.time} aria-label="Marker time" onChange={(e) => setMarker({ ...marker, time: e.target.value })} />
              <input autoFocus className="field min-w-0" value={marker.label} aria-label="What happens here" placeholder="Snare switch-up and bass drop" maxLength={120} onChange={(e) => setMarker({ ...marker, label: e.target.value })} />
            </div>
            {markerError && <p role="alert" className="mt-1.5 text-xs text-red-300">{markerError}</p>}
            <div className="mt-2 flex gap-2">
              <button type="submit" className="btn btn-primary py-1.5">Save marker</button>
              <button
                type="button"
                className="btn btn-quiet py-1.5"
                onClick={() => {
                  setMarker(null);
                  setMarkerError('');
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
        {track.markers.length > 0 ? (
          <ol className="-mx-2">
            {track.markers.map((m) => (
              <li key={m.id} className="group/marker flex items-center rounded-md hover:bg-raised">
                <button type="button" onClick={() => jump(m.time)} className="flex min-w-0 flex-1 items-baseline gap-3 px-2 py-2 text-left pointer-coarse:py-3">
                  <span className={`w-9 shrink-0 font-mono text-xs ${passed === m.id ? 'font-bold text-amber' : 'text-muted'}`}>{formatTime(m.time)}</span>
                  <span className={passed === m.id ? 'text-ink' : 'text-zinc-300'}>{m.label}</span>
                </button>
                <IconButton
                  label={`Delete marker at ${formatTime(m.time)}`}
                  className="md:pointer-fine:opacity-0 md:group-hover/marker:opacity-100 md:focus-visible:opacity-100"
                  onClick={() => onUpdate({ markers: track.markers.filter((x) => x.id !== m.id) })}
                >
                  <X size={14} />
                </IconButton>
              </li>
            ))}
          </ol>
        ) : (
          !marker && <p className="text-muted">Play the track and mark the second it gets you.</p>
        )}
      </Section>

      <Section title="Tap tempo">
        <BpmTapper bpm={track.bpm} onSave={(bpm) => onUpdate({ bpm })} />
      </Section>

      <div className="border-t border-line px-5 py-4">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto">Delete this track, its notes and its audio?</p>
            <button type="button" className="btn py-1.5 text-red-300" onClick={onDelete}>Delete track</button>
            <button type="button" autoFocus className="btn btn-quiet py-1.5" onClick={() => setConfirming(false)}>Keep</button>
          </div>
        ) : (
          <button type="button" className="btn btn-quiet -ml-3 py-1.5" onClick={() => setConfirming(true)}>
            <Trash2 size={16} /> Delete track
          </button>
        )}
      </div>
    </aside>
  );
}
