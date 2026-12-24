import { measurePeaks } from '../data/waveforms';
import { loadBlob } from '../lib/audioStore';
import { TOUCH } from '../lib/device';
import type { Track } from '../types';
import { BufferDeck, ElementDeck, type Deck, type DeckEvents } from './decks';
import { renderSynth } from './synth';

/** Decoded audio is about ten times bigger than an mp3, so larger files are streamed instead. */
const MAX_DECODE_BYTES = 40 * 1024 * 1024;
const MAX_DECODE_SECONDS = (TOUCH ? 8 : 15) * 60;
/** Phones close a page that holds too much memory. This is about 16 minutes of stereo. */
const MAX_KEPT_BYTES = (TOUCH ? 360 : 1500) * 1024 * 1024;
const FETCH_TIMEOUT = 15000;

let shared: AudioContext | null = null;
export function audioContext(): AudioContext {
  shared ??= new AudioContext();
  return shared;
}

/** The last few decoded tracks, so flipping between them is instant. */
const recent = new Map<string, AudioBuffer>();
function remember(key: string, buffer: AudioBuffer) {
  recent.delete(key);
  recent.set(key, buffer);
  const kept = () => [...recent.values()].reduce((n, b) => n + b.length * b.numberOfChannels * 4, 0);
  while (recent.size > 3 || (recent.size > 1 && kept() > MAX_KEPT_BYTES)) recent.delete(recent.keys().next().value!);
}

/** Renders in progress, so a preload and a click on the same track share the work. */
const rendering = new Map<string, Promise<AudioBuffer>>();
function renderOnce(track: Track, sketch: boolean): Promise<AudioBuffer> {
  const key = sourceKey(track, sketch);
  let job = rendering.get(key);
  if (!job) {
    job = renderSynth(sketch ? { ...track, source: { kind: 'synth' } } : track).finally(() => rendering.delete(key));
    rendering.set(key, job);
  }
  return job;
}

/** Renders a synth track ahead of time, so it starts at once when it is played. */
export function preload(track: Track): void {
  const key = sourceKey(track, false);
  if (track.source.kind !== 'synth' || recent.has(key)) return;
  // A failure here doesn't matter: playing the track tries again and reports it.
  renderOnce(track, false).then((buffer) => remember(key, buffer), () => {});
}

function sourceKey(track: Track, sketch: boolean): string {
  const { source } = track;
  if (!sketch && source.kind === 'file') return `file:${source.blobId}`;
  if (!sketch && source.kind === 'url') return `url:${source.url}`;
  if (!sketch && source.kind === 'synth' && source.patch) return `patch:${source.patch}`;
  return `drone:${track.key}:${track.bpm}`;
}

/** Downloads a link in full when its server allows it. Returns null when it should be streamed instead. */
async function download(url: string, signal: AbortSignal): Promise<ArrayBuffer | null> {
  const timed = new AbortController();
  const stop = () => timed.abort();
  const timer = window.setTimeout(stop, FETCH_TIMEOUT);
  signal.addEventListener('abort', stop, { once: true });
  try {
    const res = await fetch(url, { signal: timed.signal });
    const size = Number(res.headers.get('content-length'));
    // No length usually means a live stream, which would never finish downloading.
    if (!res.ok || !size || size > MAX_DECODE_BYTES) {
      stop();
      return null;
    }
    return await res.arrayBuffer();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

export interface Loaded {
  deck: Deck;
  /** Set when the audio was decoded, so its real waveform is known. */
  peaks?: number[];
}

/** Opens a track's audio. `sketch` ignores its own source and plays a drone in its key instead. */
export async function openTrack(track: Track, sketch: boolean, events: DeckEvents, signal: AbortSignal): Promise<Loaded> {
  const ctx = audioContext();
  const key = sourceKey(track, sketch);
  const fromBuffer = (buffer: AudioBuffer): Loaded => {
    remember(key, buffer);
    return { deck: new BufferDeck(ctx, buffer, events), peaks: measurePeaks(buffer) };
  };

  const cached = recent.get(key);
  if (cached) return fromBuffer(cached);

  const { source } = track;
  if (sketch || source.kind === 'synth') return fromBuffer(await renderOnce(track, sketch));

  const canDecode = track.duration <= MAX_DECODE_SECONDS;

  if (source.kind === 'file') {
    const blob = await loadBlob(source.blobId).catch(() => undefined);
    if (!blob) throw new Error(`“${source.fileName}” is no longer in this browser’s storage. Edit the track to add the file again.`);
    if (canDecode && blob.size <= MAX_DECODE_BYTES) {
      const buffer = await ctx.decodeAudioData(await blob.arrayBuffer()).catch(() => null);
      if (buffer) return fromBuffer(buffer);
    }
    const objectUrl = URL.createObjectURL(blob);
    try {
      const deck = await ElementDeck.load(objectUrl, events, signal);
      const dispose = deck.dispose.bind(deck);
      deck.dispose = () => {
        dispose();
        URL.revokeObjectURL(objectUrl);
      };
      return { deck };
    } catch (e) {
      URL.revokeObjectURL(objectUrl);
      throw e;
    }
  }

  if (!navigator.onLine) throw new Error('You’re offline, and this track plays from a link. Tracks you upload work without a connection.');
  const bytes = canDecode ? await download(source.url, signal) : null;
  if (signal.aborted) throw new Error('Cancelled');
  if (bytes) {
    const buffer = await ctx.decodeAudioData(bytes).catch(() => null);
    if (buffer) return fromBuffer(buffer);
  }
  return { deck: await ElementDeck.load(source.url, events, signal) };
}

/** Checks a file or link before it is added, and reports its length. Rejects with a readable message. */
export async function probe(src: string, signal: AbortSignal): Promise<number> {
  const deck = await ElementDeck.load(src, { onEnded() {}, onError() {} }, signal);
  const { duration } = deck;
  deck.dispose();
  return duration;
}
