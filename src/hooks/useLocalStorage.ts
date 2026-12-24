import { useCallback, useEffect, useRef, useState } from 'react';

function read<T>(key: string, initial: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? initial() : (JSON.parse(raw) as T);
  } catch {
    return initial();
  }
}

/**
 * React state that is saved to localStorage and kept in step across tabs.
 * `onError` runs when the browser refuses the write (storage full or blocked).
 */
export function useLocalStorage<T>(key: string, initial: () => T, onError?: () => void) {
  const [value, setValue] = useState<T>(() => read(key, initial));
  const refs = useRef({ initial, onError });
  refs.current = { initial, onError };
  const lastSaved = useRef<string | null>(null);

  useEffect(() => {
    const json = JSON.stringify(value);
    if (json === lastSaved.current) return;
    lastSaved.current = json;
    try {
      // A value that just arrived from another tab is already stored.
      if (localStorage.getItem(key) !== json) localStorage.setItem(key, json);
    } catch {
      refs.current.onError?.();
    }
  }, [key, value]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setValue(read(key, refs.current.initial));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  const update = useCallback((next: T | ((prev: T) => T)) => setValue(next), []);
  return [value, update] as const;
}
