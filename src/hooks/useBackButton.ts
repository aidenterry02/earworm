import { useEffect, useRef } from 'react';
import { TOUCH } from '../lib/device';

interface Watcher {
  onclose: (() => void) | null;
  destroy(): void;
}

/**
 * Lets Android's back button or gesture close a panel instead of leaving the app.
 * Dialogs and pop-ups get this from the browser. With a keyboard, Escape is handled in App.
 */
export function useBackButton(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const { CloseWatcher } = window as { CloseWatcher?: new () => Watcher };
    if (!open || !TOUCH || !CloseWatcher) return;
    const watcher = new CloseWatcher();
    watcher.onclose = () => latest.current();
    return () => {
      watcher.onclose = null;
      watcher.destroy();
    };
  }, [open]);
}
