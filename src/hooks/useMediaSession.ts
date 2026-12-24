import { useEffect, useRef } from 'react';
import type { Player } from './useAudioPlayer';

/** Ten seconds of silence as a WAV file. */
function silence(): string {
  const rate = 8000;
  const size = rate * 10;
  const bytes = new Uint8Array(44 + size).fill(128, 44);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, size, true);
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
}

/**
 * Lock screen, notification and headset controls.
 *
 * Browsers only show these for an <audio> element, and most tracks here play through the Web Audio API.
 * So a silent element runs alongside them. It also hears about interruptions, such as a phone call.
 */
export function useMediaSession(player: Player) {
  const latest = useRef(player);
  latest.current = player;
  const carrier = useRef<HTMLAudioElement | null>(null);
  /** Whether the carrier should be running, to tell our own pauses from the system's. */
  const wanted = useRef(false);

  const { status, track, duration, rate, getTime } = player;
  const active = status === 'playing' || status === 'loading';

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    if (active && !carrier.current) {
      const el = new Audio(silence());
      el.loop = true;
      el.addEventListener('pause', () => {
        if (wanted.current && latest.current.status === 'playing') latest.current.toggle();
      });
      carrier.current = el;
    }
    wanted.current = active;
    // Without the carrier the music still plays; only the outside controls are missing.
    if (active) carrier.current?.play().catch(() => {});
    else carrier.current?.pause();
    navigator.mediaSession.playbackState = active ? 'playing' : status === 'idle' ? 'none' : 'paused';
  }, [active, status]);

  const title = track?.title;
  const artist = track?.artist;
  const album = track?.album;
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = title
      ? new MediaMetadata({ title, artist, album, artwork: [{ src: new URL('icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }] })
      : null;
  }, [title, artist, album]);

  // Runs after every player change, which includes seeks.
  useEffect(() => {
    if (!('mediaSession' in navigator) || !duration) return;
    navigator.mediaSession.setPositionState({ duration, playbackRate: rate, position: Math.min(getTime(), duration) });
  }, [player, duration, rate, getTime]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const now = () => latest.current;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => now().status !== 'playing' && now().toggle()],
      ['pause', () => now().status === 'playing' && now().toggle()],
      ['previoustrack', () => now().previous()],
      ['nexttrack', () => now().next()],
      ['seekto', (e) => e.seekTime !== undefined && now().seek(e.seekTime)],
    ];
    for (const [action, run] of handlers) navigator.mediaSession.setActionHandler(action, run);
    return () => {
      for (const [action] of handlers) navigator.mediaSession.setActionHandler(action, null);
      wanted.current = false;
      carrier.current?.pause();
    };
  }, []);
}
