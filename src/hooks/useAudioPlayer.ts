import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Deck } from '../audio/decks';
import { audioContext, openTrack, preload } from '../audio/load';
import { clamp } from '../lib/format';
import type { LoopPoints, Track } from '../types';
import { useLocalStorage } from './useLocalStorage';

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export const RATES = [0.75, 1, 1.25] as const;
/** Shorter loops than this turn into a buzz. */
export const MIN_LOOP = 0.1;

interface PlayerState {
  trackId: string | null;
  status: PlayerStatus;
  error: string | null;
  /** True while a drone is standing in for audio that wouldn't load. */
  sketch: boolean;
  duration: number;
  peaks?: number[];
}

interface PlayOptions {
  /** Track ids that Previous and Next step through. Keeps the current queue when left out. */
  queue?: string[];
  at?: number;
  sketch?: boolean;
}

const IDLE: PlayerState = { trackId: null, status: 'idle', error: null, sketch: false, duration: 0 };

export function useAudioPlayer(
  tracks: Track[],
  /** Called with facts learned from the audio and with loop changes, so they can be saved on the track. */
  updateTrack: (id: string, patch: Partial<Track>) => void,
) {
  const [state, setState] = useState<PlayerState>(IDLE);
  const [volume, setVolumeState] = useLocalStorage('earworm.volume', () => 0.8);
  const [rate, setRate] = useState(1);
  const [loopOn, setLoopOn] = useState(false);

  const deck = useRef<Deck | null>(null);
  const loading = useRef<AbortController | null>(null);
  const queue = useRef<string[]>([]);
  /** Where playback will begin once the track that is loading is ready. */
  const startAt = useRef(0);

  const track = tracks.find((t) => t.id === state.trackId) ?? null;
  // Callbacks read the newest values from here, which keeps them stable between renders.
  const latest = useRef({ tracks, state, volume, rate, loopOn, updateTrack, track });
  latest.current = { tracks, state, volume, rate, loopOn, updateTrack, track };

  const unload = useCallback(() => {
    loading.current?.abort();
    loading.current = null;
    deck.current?.dispose();
    deck.current = null;
    startAt.current = 0;
    setState(IDLE);
    setLoopOn(false);
  }, []);

  const fail = useCallback((message: string) => {
    deck.current?.dispose();
    deck.current = null;
    setState((s) => ({ ...s, status: 'error', error: message }));
  }, []);

  const start = useCallback(async () => {
    const current = deck.current;
    if (!current) return;
    try {
      await current.play();
      if (deck.current === current) setState((s) => ({ ...s, status: 'playing', error: null }));
    } catch (e) {
      if (deck.current !== current) return;
      // The browser wants a fresh click before it makes sound: wait on pause instead of reporting an error.
      if (e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'AbortError')) {
        setState((s) => ({ ...s, status: 'paused' }));
      } else fail('Playback stopped unexpectedly. Try again.');
    }
  }, [fail]);

  const step = useRef<(direction: 1 | -1) => boolean>(() => false);

  const play = useCallback(
    async (id: string, { queue: nextQueue, at = 0, sketch = false }: PlayOptions = {}) => {
      const next = latest.current.tracks.find((t) => t.id === id);
      if (!next) return;
      // Wake audio during the click itself; Safari ignores it later.
      void audioContext().resume();
      if (nextQueue) queue.current = nextQueue;

      loading.current?.abort();
      deck.current?.dispose();
      deck.current = null;
      const abort = new AbortController();
      loading.current = abort;
      startAt.current = at;
      if (latest.current.state.trackId !== id) setLoopOn(false);
      setState({ trackId: id, status: 'loading', error: null, sketch, duration: sketch ? 0 : next.duration });

      try {
        const opened = await openTrack(
          next,
          sketch,
          {
            onEnded: () => {
              if (step.current(1)) return;
              deck.current?.seek(0);
              setState((s) => ({ ...s, status: 'paused' }));
            },
            onError: fail,
            onDuration: (duration) => setState((s) => (s.trackId === id ? { ...s, duration } : s)),
          },
          abort.signal,
        );
        if (abort.signal.aborted) {
          opened.deck.dispose();
          return;
        }
        deck.current = opened.deck;
        opened.deck.setVolume(latest.current.volume);
        opened.deck.setRate(latest.current.rate);
        opened.deck.seek(startAt.current);
        const { duration } = opened.deck;
        setState((s) => ({ ...s, duration, peaks: opened.peaks }));
        if (!sketch) latest.current.updateTrack(id, { duration, ...(opened.peaks && { peaks: opened.peaks }) });
        await start();
        const upcoming = latest.current.tracks.find((t) => t.id === queue.current[queue.current.indexOf(id) + 1]);
        if (upcoming && !abort.signal.aborted) preload(upcoming);
      } catch (e) {
        if (!abort.signal.aborted) fail(e instanceof Error ? e.message : 'This track couldn’t be played.');
      }
    },
    [fail, start],
  );

  step.current = (direction) => {
    const { state: s, tracks: all } = latest.current;
    const ids = queue.current.filter((id) => all.some((t) => t.id === id));
    const next = ids[ids.indexOf(s.trackId ?? '') + direction];
    if (!next || !ids.includes(s.trackId ?? '')) return false;
    void play(next);
    return true;
  };

  const getTime = useCallback(() => deck.current?.time() ?? startAt.current, []);
  const getLevel = useCallback(() => deck.current?.level() ?? 0, []);

  const seek = useCallback((time: number) => {
    const t = clamp(time, 0, latest.current.state.duration || Infinity);
    if (deck.current) deck.current.seek(t);
    else startAt.current = t;
    // A new object makes paused waveforms redraw at the new position.
    setState((s) => ({ ...s }));
  }, []);

  const toggle = useCallback(() => {
    const { state: s } = latest.current;
    if (!s.trackId) return;
    if (s.status === 'playing') {
      deck.current?.pause();
      setState((prev) => ({ ...prev, status: 'paused' }));
    } else if (s.status === 'paused') void start();
    else if (s.status === 'error') void play(s.trackId, { at: startAt.current });
  }, [play, start]);

  const next = useCallback(() => void step.current(1), []);

  const previous = useCallback(() => {
    if (getTime() > 3 || !step.current(-1)) seek(0);
  }, [getTime, seek]);

  const setVolume = useCallback(
    (v: number) => {
      setVolumeState(v);
      deck.current?.setVolume(v);
    },
    [setVolumeState],
  );

  const changeRate = useCallback((r: number) => {
    setRate(r);
    deck.current?.setRate(r);
  }, []);

  const setLoop = useCallback((loop: LoopPoints) => {
    const { track: t } = latest.current;
    if (!t) return;
    latest.current.updateTrack(t.id, { loop });
    if (loop.a === null || loop.b === null) setLoopOn(false);
  }, []);

  /** Pins one end of the loop to the playhead. Once both ends are set, the loop starts. */
  const markLoop = useCallback(
    (end: 'a' | 'b') => {
      const { track: t, state: s } = latest.current;
      if (!t || !s.duration) return;
      const now = getTime();
      const loop = { ...t.loop, [end]: now };
      if (loop.a !== null && loop.b !== null && loop.b - loop.a < MIN_LOOP) loop[end === 'a' ? 'b' : 'a'] = null;
      setLoop(loop);
      if (loop.a !== null && loop.b !== null) setLoopOn(true);
    },
    [getTime, setLoop],
  );

  /** Turns the loop on or off. With no points set yet, loops two bars from the playhead. */
  const toggleLoop = useCallback(() => {
    const { track: t, state: s, loopOn: on } = latest.current;
    if (!t || !s.duration) return;
    if (on) {
      setLoopOn(false);
      return;
    }
    if (t.loop.a === null || t.loop.b === null) {
      const length = Math.min((2 * 240) / (t.bpm ?? 120), s.duration);
      const a = t.loop.a ?? (t.loop.b !== null ? Math.max(0, t.loop.b - length) : Math.min(getTime(), s.duration - length));
      setLoop({ a, b: t.loop.b ?? Math.min(a + length, s.duration) });
    }
    setLoopOn(true);
  }, [getTime, setLoop]);

  const clearLoop = useCallback(() => setLoop({ a: null, b: null }), [setLoop]);

  // Hand the loop to the deck whenever the points, the switch or the loaded audio change.
  const a = track?.loop.a ?? null;
  const b = track?.loop.b ?? null;
  const { duration, status } = state;
  const ready = status === 'playing' || status === 'paused';
  useEffect(() => {
    if (!ready || !deck.current) return;
    const end = b !== null && duration ? Math.min(b, duration) : b;
    deck.current.setLoop(loopOn && a !== null && end !== null && end - a >= MIN_LOOP / 2 ? { a, b: end } : null);
  }, [a, b, loopOn, ready, duration, state.trackId, state.sketch]);

  // Stop if the loaded track is deleted or its audio is swapped for something else.
  const sourceId = track ? JSON.stringify(track.source) : null;
  const loadedSource = useRef<{ id: string | null; source: string | null }>({ id: null, source: null });
  useEffect(() => {
    const before = loadedSource.current;
    loadedSource.current = { id: state.trackId, source: sourceId };
    if (state.trackId && (sourceId === null || (before.id === state.trackId && before.source !== sourceId))) unload();
  }, [state.trackId, sourceId, unload]);

  useEffect(
    () => () => {
      loading.current?.abort();
      deck.current?.dispose();
      deck.current = null;
    },
    [],
  );

  return useMemo(
    () => ({
      ...state, track, volume, rate, loopOn,
      play, toggle, next, previous, seek, getTime, getLevel, setVolume, setRate: changeRate,
      setLoop, markLoop, toggleLoop, clearLoop,
    }),
    [state, track, volume, rate, loopOn, play, toggle, next, previous, seek, getTime, getLevel, setVolume, changeRate, setLoop, markLoop, toggleLoop, clearLoop],
  );
}

export type Player = ReturnType<typeof useAudioPlayer>;
