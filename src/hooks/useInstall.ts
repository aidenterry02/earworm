import { useCallback, useEffect, useState } from 'react';
import { isInstalled } from '../lib/device';

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

/** Offline support, the browser's install prompt, and new versions of the app. */
export function useInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    // Ask the browser not to clear the library when disk space runs low. Installed apps usually get a yes.
    if (isInstalled()) navigator.storage?.persist?.().catch(() => {});
    if (!import.meta.env.PROD) return;

    const register = async () => {
      if (!('serviceWorker' in navigator)) return;
      const registration = await navigator.serviceWorker.register('./sw.js');
      // On a first visit there is no older version to replace, so there is nothing to announce.
      const announce = () => navigator.serviceWorker.controller && setWaiting(registration.waiting);
      announce();
      registration.addEventListener('updatefound', () => {
        registration.installing?.addEventListener('statechange', announce);
      });
    };
    // Unavailable without https or in some private windows. The app works the same, just not offline.
    register().catch(() => {});
  }, []);

  const install = useCallback(async () => {
    // Each prompt can be shown once. The browser sends a new one if this is dismissed.
    setPrompt(null);
    await prompt?.prompt();
  }, [prompt]);

  const update = useCallback(() => {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    waiting?.postMessage('activate');
  }, [waiting]);

  return { install: prompt ? install : null, update: waiting ? update : null };
}
