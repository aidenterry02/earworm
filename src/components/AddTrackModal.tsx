import { AudioLines, FileAudio, Link2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { probe } from '../audio/load';
import { saveBlob } from '../lib/audioStore';
import { TOUCH } from '../lib/device';
import { formatTime, uid } from '../lib/format';
import { ALL_KEYS, camelot } from '../lib/keys';
import type { AudioSource, Track } from '../types';
import { Chip, IconButton } from './ui';

interface AddTrackModalProps {
  /** Set when editing an existing track. */
  track?: Track;
  /** A file that was dropped onto the page. */
  initialFile?: File;
  knownMoods: string[];
  onSave: (track: Track) => void;
  onClose: () => void;
}

type Tab = AudioSource['kind'];
type Check = { state: 'none' | 'checking' } | { state: 'ok'; duration: number } | { state: 'bad'; message: string };

const TABS: { id: Tab; label: string; icon: typeof Upload }[] = [
  { id: 'file', label: 'Upload file', icon: Upload },
  { id: 'url', label: 'Audio link', icon: Link2 },
  { id: 'synth', label: 'No audio', icon: AudioLines },
];

const PAGES = /(^|\.)(youtube\.com|youtu\.be|spotify\.com|soundcloud\.com|bandcamp\.com|music\.apple\.com|tidal\.com)$/;

function readUrl(text: string): URL | null {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** "Artist - Title.mp3" -> both fields. */
function fromFileName(name: string) {
  const base = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const split = /^(?:\d{1,3}[.\s-]+)?(.+?)\s+[-–]\s+(.+)$/.exec(base);
  return split ? { artist: split[1], title: split[2] } : { artist: '', title: base };
}

export function AddTrackModal({ track, initialFile, knownMoods, onSave, onClose }: AddTrackModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>(track?.source.kind ?? 'file');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState(track?.source.kind === 'url' ? track.source.url : '');
  const [check, setCheck] = useState<Check>({ state: 'none' });
  const [dragging, setDragging] = useState(false);
  const [fields, setFields] = useState({
    title: track?.title ?? '',
    artist: track?.artist ?? '',
    album: track?.album ?? '',
    genre: track?.genre ?? '',
    year: track?.year?.toString() ?? '',
    bpm: track?.bpm?.toString() ?? '',
    key: track?.key ?? '',
    notes: track?.notes ?? '',
  });
  const [moods, setMoods] = useState<string[]>(track?.moods ?? []);
  const [newMood, setNewMood] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const checking = useRef<AbortController | null>(null);

  const set = (name: keyof typeof fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [name]: e.target.value }));

  /** Loads just enough of the audio to know that it plays and how long it is. */
  const runCheck = async (src: string) => {
    checking.current?.abort();
    const abort = new AbortController();
    checking.current = abort;
    setCheck({ state: 'checking' });
    try {
      const duration = await probe(src, abort.signal);
      if (!abort.signal.aborted) setCheck({ state: 'ok', duration });
    } catch (e) {
      if (!abort.signal.aborted) setCheck({ state: 'bad', message: e instanceof Error ? e.message : 'This audio couldn’t be read.' });
    }
  };

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    setTab('file');
    setFile(f);
    setError('');
    const guess = fromFileName(f.name);
    setFields((old) => ({ ...old, title: old.title || guess.title, artist: old.artist || guess.artist }));
    const src = URL.createObjectURL(f);
    void runCheck(src).finally(() => URL.revokeObjectURL(src));
  };

  const checkUrl = () => {
    const parsed = readUrl(url);
    if (!url.trim()) setCheck({ state: 'none' });
    else if (!parsed) setCheck({ state: 'bad', message: 'Links start with https:// or http://.' });
    else if (PAGES.test(parsed.hostname)) setCheck({ state: 'bad', message: 'That’s a web page, not an audio file. Use a link that ends in something like .mp3, or upload the file.' });
    else void runCheck(parsed.href);
  };

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    if (initialFile) pickFile(initialFile);
    return () => checking.current?.abort();
    // Runs once, when the dialog opens.
  }, []);

  const addMood = () => {
    const added = newMood.split(',').map((m) => m.trim()).filter(Boolean);
    setMoods((old) => {
      const next = [...old];
      for (const m of added) {
        const known = knownMoods.find((k) => k.toLowerCase() === m.toLowerCase()) ?? m;
        if (!next.some((x) => x.toLowerCase() === known.toLowerCase())) next.push(known);
      }
      return next;
    });
    setNewMood('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const whole = (text: string, lo: number, hi: number) => {
      if (!text.trim()) return null;
      const n = Math.round(Number(text));
      return n >= lo && n <= hi ? n : undefined;
    };
    const bpm = whole(fields.bpm, 20, 400);
    const year = whole(fields.year, 1860, new Date().getFullYear() + 1);
    if (!fields.title.trim()) return setError('Give the track a title.');
    if (bpm === undefined) return setError('BPM should be a number between 20 and 400.');
    if (year === undefined) return setError('Check the year. It should have four digits, like 1997.');

    let source: AudioSource;
    const old = track?.source;
    if (tab === 'file') {
      if (file) {
        if (check.state === 'checking') return setError('Still reading that file. Try again in a second.');
        if (check.state === 'bad') return setError('That file can’t be played. Choose another one.');
        source = { kind: 'file', blobId: uid(), fileName: file.name };
      } else if (old?.kind === 'file') source = old;
      else return setError('Choose an audio file, or switch to a link or no audio.');
    } else if (tab === 'url') {
      const parsed = readUrl(url);
      if (!parsed) return setError('Paste a full link to an audio file, starting with https://.');
      source = { kind: 'url', url: parsed.href };
    } else source = old?.kind === 'synth' ? old : { kind: 'synth' };

    setSaving(true);
    if (source.kind === 'file' && file) {
      try {
        await saveBlob(source.blobId, file);
        // Ask the browser not to clear uploads when disk space runs low.
        void navigator.storage?.persist?.();
      } catch {
        setSaving(false);
        return setError('Your browser refused to store this file. Free up disk space, or leave private browsing, and try again.');
      }
    }

    const typed = newMood.split(',').map((m) => m.trim()).filter((m) => m && !moods.some((x) => x.toLowerCase() === m.toLowerCase()));
    const sameAudio = track !== undefined && JSON.stringify(source) === JSON.stringify(track.source);
    const sameSound = sameAudio && (source.kind !== 'synth' || source.patch !== undefined || (track.key === fields.key && track.bpm === bpm));
    onSave({
      id: track?.id ?? uid(),
      favorite: track?.favorite ?? false,
      addedAt: track?.addedAt ?? Date.now(),
      markers: track?.markers ?? [],
      loop: sameAudio && track ? track.loop : { a: null, b: null },
      peaks: sameSound ? track?.peaks : undefined,
      duration: sameSound && track ? track.duration : check.state === 'ok' ? check.duration : 0,
      source,
      title: fields.title.trim(),
      artist: fields.artist.trim() || 'Unknown artist',
      album: fields.album.trim(),
      genre: fields.genre.trim(),
      year,
      bpm,
      key: fields.key,
      moods: [...moods, ...typed],
      notes: fields.notes.trim(),
    });
  };

  const checkLine =
    check.state === 'checking' ? <p className="text-muted">Reading the audio…</p>
    : check.state === 'ok' ? <p className="text-emerald-300">Ready to play{check.duration ? `, ${formatTime(check.duration)} long` : ''}.</p>
    : check.state === 'bad' ? <p className="text-red-300">{check.message}{tab === 'url' && ' You can still save it and fix the link later.'}</p>
    : null;

  const currentFile = file?.name ?? (track?.source.kind === 'file' ? track.source.fileName : null);
  const text = (name: 'title' | 'artist' | 'album' | 'genre' | 'year' | 'bpm', label: string, span: string, extra = {}) => (
    <label className={span}>
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <input className={`field ${name === 'year' || name === 'bpm' ? 'font-mono' : ''}`} value={fields[name]} onChange={set(name)} maxLength={120} {...extra} />
    </label>
  );

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="add-track-title"
      className="sheet md:w-[min(40rem,calc(100vw-1.5rem))]"
    >
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line py-3 pr-3 pl-5">
          <h2 id="add-track-title" className="text-base font-semibold">{track ? 'Edit track' : 'Add a track'}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <div>
            <div role="tablist" aria-label="Where the audio comes from" className="mb-3 flex gap-1 rounded-md bg-vinyl p-1">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => {
                    if (id === tab) return;
                    setTab(id);
                    setError('');
                    checking.current?.abort();
                    setFile(null);
                    setCheck({ state: 'none' });
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded py-1.5 text-sm transition-colors pointer-coarse:min-h-11 ${tab === id ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}
                >
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>

            {tab === 'file' && (
              <label
                className={`flex cursor-pointer items-center gap-4 rounded-md border border-dashed px-4 py-5 transition-colors focus-within:border-amber hover:border-zinc-500 ${dragging ? 'border-amber bg-raised' : 'border-edge'}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragging(false);
                  pickFile(e.dataTransfer.files[0]);
                }}
              >
                <FileAudio size={26} className="shrink-0 text-amber" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{currentFile ?? (TOUCH ? 'Choose an audio file' : 'Choose an audio file or drop it here')}</span>
                  <span className="block text-xs text-muted">{currentFile ? `${TOUCH ? 'Tap' : 'Click'} to swap it for another file.` : 'MP3, WAV, OGG or M4A. It stays on this device.'}</span>
                </span>
                <input type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
              </label>
            )}
            {tab === 'url' && (
              <label className="block">
                <span className="mb-1 block text-xs text-muted">Direct link to an audio file</span>
                <input
                  type="url"
                  className="field font-mono text-xs"
                  value={url}
                  placeholder="https://example.com/groove.mp3"
                  onChange={(e) => {
                    setUrl(e.target.value);
                    checking.current?.abort();
                    setCheck({ state: 'none' });
                  }}
                  onBlur={() => check.state === 'none' && checkUrl()}
                />
              </label>
            )}
            {tab === 'synth' && (
              <p className="text-muted">
                {track?.source.kind === 'synth' && track.source.patch
                  ? 'This demo track plays a sketch that Earworm generates.'
                  : 'Keep it as a journal entry. Pressing play gives you a drone in its key with a pulse at its tempo.'}
              </p>
            )}
            <div aria-live="polite" className="mt-2 text-xs">{checkLine}</div>
          </div>

          <div className="grid grid-cols-6 gap-3">
            {text('title', 'Title', 'col-span-6 sm:col-span-3')}
            {text('artist', 'Artist', 'col-span-6 sm:col-span-3')}
            {text('album', 'Album or release', 'col-span-6 sm:col-span-3')}
            {text('genre', 'Genre', 'col-span-6 sm:col-span-3')}
            {text('year', 'Year', 'col-span-3 sm:col-span-2', { inputMode: 'numeric', placeholder: '1997' })}
            {text('bpm', 'BPM', 'col-span-3 sm:col-span-2', { inputMode: 'numeric', placeholder: '88' })}
            <label className="col-span-6 sm:col-span-2">
              <span className="mb-1 block text-xs text-muted">Key</span>
              <select className="field font-mono" value={fields.key} onChange={set('key')}>
                <option value="">Unknown</option>
                {ALL_KEYS.map((k) => (
                  <option key={k} value={k}>{k} ({camelot(k)})</option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <span id="moods-label" className="mb-1.5 block text-xs text-muted">Moods and tags</span>
            <div role="group" aria-labelledby="moods-label" className="flex flex-wrap items-center gap-1.5">
              {[...new Set([...knownMoods, ...moods])].map((m) => (
                <Chip key={m} on={moods.includes(m)} onClick={() => setMoods((old) => (old.includes(m) ? old.filter((x) => x !== m) : [...old, m]))}>
                  {m}
                </Chip>
              ))}
              <input
                className="field w-32 rounded-full px-3 py-1 text-xs"
                value={newMood}
                onChange={(e) => setNewMood(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ',') return;
                  e.preventDefault();
                  addMood();
                }}
                onBlur={addMood}
                placeholder="New tag"
                aria-label="New tag, press Enter to add"
                maxLength={60}
              />
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs text-muted">Why it’s an Earworm</span>
            <textarea className="field min-h-28 leading-relaxed" value={fields.notes} onChange={set('notes')} placeholder="The snare is late, the bass is early, and I can’t stop humming the gap." />
          </label>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-line px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {error && <p role="alert" className="mr-auto text-xs text-red-300">{error}</p>}
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving} className="btn btn-primary">{saving ? 'Saving…' : track ? 'Save changes' : 'Add track'}</button>
        </footer>
      </form>
    </dialog>
  );
}
