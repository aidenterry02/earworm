import type { AudioSource, Crate, Track } from '../types';
import { deleteBlob, loadBlob, saveBlob } from './audioStore';
import { uid } from './format';
import { readZip, writeZip, type ZipEntry, type ZipFile } from './zip';

export interface Library {
  tracks: Track[];
  crates: Crate[];
}

interface AudioEntry {
  path: string;
  type: string;
}

const INDEX = 'library.json';
const VERSION = 1;

const blobIds = (tracks: Track[]) => new Set(tracks.flatMap((t) => (t.source.kind === 'file' ? [t.source.blobId] : [])));

export interface Backup {
  file: Blob;
  name: string;
  /** Titles whose uploaded audio had already gone missing from this browser. */
  missing: string[];
}

/** Packs tracks, crates and uploaded audio into one zip. The audio keeps readable names, so it is usable without Earworm. */
export async function createBackup({ tracks, crates }: Library, onProgress: (share: number) => void): Promise<Backup> {
  const audio: Record<string, AudioEntry> = {};
  const entries: ZipEntry[] = [];
  const missing: string[] = [];
  const used = new Set<string>();

  for (const track of tracks) {
    if (track.source.kind !== 'file' || audio[track.source.blobId]) continue;
    const { blobId, fileName } = track.source;
    const data = await loadBlob(blobId);
    if (!data) {
      missing.push(track.title);
      continue;
    }
    const safe = fileName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '') || 'audio';
    const dot = safe.lastIndexOf('.') > 0 ? safe.lastIndexOf('.') : safe.length;
    let path = `audio/${safe}`;
    for (let n = 2; used.has(path.toLowerCase()); n++) path = `audio/${safe.slice(0, dot)} (${n})${safe.slice(dot)}`;
    used.add(path.toLowerCase());
    audio[blobId] = { path, type: data.type };
    entries.push({ name: path, data });
  }

  const index = JSON.stringify({ app: 'earworm', version: VERSION, savedAt: Date.now(), tracks, crates, audio }, null, 1);
  entries.unshift({ name: INDEX, data: new Blob([index], { type: 'application/json' }) });
  const total = entries.reduce((n, e) => n + e.data.size, 0);
  let done = 0;
  const file = await writeZip(entries, (n) => onProgress((done += n) / total));

  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return { file, name: `earworm-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.zip`, missing };
}

export interface OpenedBackup extends Library {
  savedAt: number;
  audio: Map<string, { file: ZipFile; type: string }>;
  audioBytes: number;
}

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown) => list(v).filter((x): x is string => typeof x === 'string');

function readSource(v: unknown): AudioSource {
  if (isObject(v)) {
    if (v.kind === 'file' && text(v.blobId)) return { kind: 'file', blobId: text(v.blobId), fileName: text(v.fileName) || 'audio' };
    if (v.kind === 'url' && /^https?:\/\//i.test(text(v.url))) return { kind: 'url', url: text(v.url) };
    if (v.kind === 'synth' && text(v.patch)) return { kind: 'synth', patch: text(v.patch) };
  }
  return { kind: 'synth' };
}

/** Fills in anything missing, so an edited or older backup can't leave the app with a track it can't draw. */
function readTrack(v: unknown): Track[] {
  if (!isObject(v) || !text(v.id)) return [];
  const loop = isObject(v.loop) ? v.loop : {};
  const peaks = list(v.peaks).map((p) => number(p) ?? 0);
  return [{
    id: text(v.id),
    title: text(v.title) || 'Untitled',
    artist: text(v.artist) || 'Unknown artist',
    album: text(v.album),
    year: number(v.year),
    genre: text(v.genre),
    bpm: number(v.bpm),
    key: text(v.key),
    moods: strings(v.moods),
    notes: text(v.notes),
    markers: list(v.markers).flatMap((m) => (isObject(m) && number(m.time) !== null ? [{ id: text(m.id) || uid(), time: number(m.time)!, label: text(m.label) }] : [])),
    source: readSource(v.source),
    duration: number(v.duration) ?? 0,
    ...(peaks.length > 0 && { peaks }),
    loop: { a: number(loop.a), b: number(loop.b) },
    favorite: v.favorite === true,
    addedAt: number(v.addedAt) ?? Date.now(),
  }];
}

const readCrate = (v: unknown): Crate[] =>
  isObject(v) && text(v.id) ? [{ id: text(v.id), name: text(v.name) || 'Crate', trackIds: strings(v.trackIds), createdAt: number(v.createdAt) ?? Date.now() }] : [];

/** Reads a backup without changing anything yet. Rejects with a readable message. */
export async function openBackup(file: Blob): Promise<OpenedBackup> {
  const files = await readZip(file).catch(() => {
    throw new Error('That isn’t an Earworm backup, or the file is incomplete.');
  });
  const index = files.get(INDEX);
  if (!index) throw new Error('That zip has no Earworm library in it.');
  let data: unknown;
  try {
    data = JSON.parse(await (await index.read('application/json')).text());
  } catch {
    throw new Error('This backup’s library list is damaged.');
  }
  if (!isObject(data) || data.app !== 'earworm') throw new Error('That zip has no Earworm library in it.');
  if ((number(data.version) ?? 0) > VERSION) throw new Error('This backup is from a newer version of Earworm. Update the app, then try again.');

  const tracks = [...new Map(list(data.tracks).flatMap(readTrack).map((t) => [t.id, t])).values()];
  const known = new Set(tracks.map((t) => t.id));
  const crates = list(data.crates).flatMap(readCrate).map((c) => ({ ...c, trackIds: [...new Set(c.trackIds)].filter((id) => known.has(id)) }));
  const listed = isObject(data.audio) ? data.audio : {};
  const audio: OpenedBackup['audio'] = new Map();
  let audioBytes = 0;
  for (const id of blobIds(tracks)) {
    const entry = Object.hasOwn(listed, id) ? listed[id] : null;
    const packed = isObject(entry) ? files.get(text(entry.path)) : undefined;
    if (!packed) continue;
    audio.set(id, { file: packed, type: isObject(entry) ? text(entry.type) : '' });
    audioBytes += packed.size;
  }
  return { savedAt: number(data.savedAt) ?? 0, tracks, crates, audio, audioBytes };
}

/** The library with whatever it lacks from the backup. Anything already here stays as it is. */
export function addMissing(here: Library, backup: Library): Library {
  const have = new Set(here.tracks.map((t) => t.id));
  const crates = here.crates.map((c) => {
    const saved = backup.crates.find((b) => b.id === c.id);
    return saved ? { ...c, trackIds: [...new Set([...c.trackIds, ...saved.trackIds])] } : c;
  });
  return {
    tracks: [...here.tracks, ...backup.tracks.filter((t) => !have.has(t.id))],
    crates: [...crates, ...backup.crates.filter((b) => !here.crates.some((c) => c.id === b.id))],
  };
}

/**
 * Moves from one library to another. Audio is written first and old audio is removed last,
 * so a failure on the way leaves the current library untouched.
 */
export async function restore(from: Library, to: Library, backup: OpenedBackup, save: (library: Library) => void, onProgress: (share: number) => void): Promise<void> {
  const before = blobIds(from.tracks);
  const after = blobIds(to.tracks);
  const wanted: string[] = [];
  for (const id of after) if (backup.audio.has(id) && !(before.has(id) && (await loadBlob(id)))) wanted.push(id);
  const total = wanted.reduce((n, id) => n + backup.audio.get(id)!.file.size, 0);
  const written: string[] = [];
  let done = 0;
  try {
    for (const id of wanted) {
      const { file, type } = backup.audio.get(id)!;
      const blob = await file.read(type, (n) => onProgress((done += n) / total));
      written.push(id);
      await saveBlob(id, blob);
    }
    save(to);
  } catch (e) {
    for (const id of written) if (!before.has(id)) await deleteBlob(id).catch(() => {});
    if (e instanceof DOMException) throw new Error('There isn’t enough free storage for this backup. Nothing was changed.');
    throw new Error(`${e instanceof Error ? e.message : 'The backup couldn’t be read.'} Nothing was changed.`);
  }
  // Leftover files only cost space, so a failure here isn't worth reporting.
  for (const id of before) if (!after.has(id)) await deleteBlob(id).catch(() => {});
}
