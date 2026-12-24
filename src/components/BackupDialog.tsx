import { Download, FolderOpen, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { addMissing, createBackup, openBackup, restore, type Backup, type Library, type OpenedBackup } from '../lib/backup';
import { TOUCH, saveFile } from '../lib/device';
import { IconButton } from './ui';

interface BackupDialogProps {
  library: Library;
  lastBackup: number | null;
  onBackedUp: () => void;
  /** Saves a restored library. Throws when the browser won't store it. */
  onRestore: (library: Library) => void;
  onClose: () => void;
}

const count = (n: number, thing: string) => `${n} ${n === 1 ? thing : `${thing}s`}`;
const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : bytes < 1e9 ? `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function BackupDialog({ library, lastBackup, onBackedUp, onRestore, onClose }: BackupDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [backupError, setBackupError] = useState('');
  const [saved, setSaved] = useState(false);
  const [opened, setOpened] = useState<OpenedBackup | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [restored, setRestored] = useState('');
  const [packed, setPacked] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Packed ahead of time, so the button can show the size and save at once.
  useEffect(() => {
    let current = true;
    setBackup(null);
    setBackupError('');
    createBackup(library, (share) => current && setPacked(share)).then(
      (made) => current && setBackup(made),
      (e: unknown) => current && setBackupError(message(e, 'The backup couldn’t be made.')),
    );
    return () => {
      current = false;
    };
  }, [library]);

  const open = async (file: File | undefined) => {
    if (!file) return;
    setRestoreError('');
    setRestored('');
    setOpened(null);
    try {
      setOpened(await openBackup(file));
    } catch (e) {
      setRestoreError(message(e, 'That file couldn’t be read.'));
    }
  };

  const run = async (to: Library) => {
    if (!opened) return;
    setRestoring(true);
    setRestoreError('');
    setProgress(0);
    try {
      await restore(library, to, opened, onRestore, setProgress);
      setRestored(`Done. You have ${count(to.tracks.length, 'track')} and ${count(to.crates.length, 'crate')}.`);
      setOpened(null);
      setSaved(false);
    } catch (e) {
      setRestoreError(message(e, 'The backup couldn’t be restored.'));
    } finally {
      setRestoring(false);
    }
  };

  const merged = opened && addMissing(library, opened);
  const added = merged ? merged.tracks.length - library.tracks.length : 0;
  const lost = opened ? library.tracks.filter((t) => !opened.tracks.some((b) => b.id === t.id)).length : 0;
  const absent = opened ? opened.tracks.filter((t) => t.source.kind === 'file' && !opened.audio.has(t.source.blobId)).length : 0;

  return (
    <dialog ref={dialog} onClose={onClose} onCancel={(e) => restoring && e.preventDefault()} aria-labelledby="backup-title" className="sheet md:w-[min(30rem,calc(100vw-1.5rem))]">
      <header className="flex items-center justify-between border-b border-line py-3 pr-3 pl-5">
        <h2 id="backup-title" className="text-base font-semibold">Back up and restore</h2>
        <IconButton label="Close" disabled={restoring} onClick={onClose}>
          <X size={18} />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <section className="p-5">
          <h3 className="font-semibold">Save a backup</h3>
          <p className="mt-1.5 text-muted">
            Your library lives only in this browser. A backup puts {count(library.tracks.length, 'track')}, {count(library.crates.length, 'crate')} and all uploaded audio in one file.
          </p>
          <button
            type="button"
            disabled={!backup || restoring}
            className="btn btn-primary mt-4 w-full"
            onClick={() => {
              if (!backup) return;
              saveFile(backup.file, backup.name);
              setSaved(true);
              onBackedUp();
            }}
          >
            <Download size={16} />
            {backup ? `Save backup, ${size(backup.file.size)}` : backupError ? 'No backup to save' : `Packing, ${Math.round(packed * 100)}%`}
          </button>
          <div aria-live="polite" className="mt-2.5 text-xs text-muted">
            {backupError ? (
              <p className="text-red-300">{backupError}</p>
            ) : saved ? (
              <p>Look for {backup?.name} in {TOUCH ? 'your phone’s Downloads' : 'your downloads'}. Keep a copy somewhere else too, such as Drive.</p>
            ) : (
              <p>{lastBackup ? `Last backup: ${day(lastBackup)}.` : 'You haven’t saved a backup yet.'}</p>
            )}
            {backup && backup.missing.length > 0 && (
              <p className="mt-1.5 text-red-300">Left out, because this browser no longer has the audio: {backup.missing.join(', ')}. Their notes are included.</p>
            )}
          </div>
        </section>

        <section className="border-t border-line p-5">
          <h3 className="font-semibold">Restore from a backup</h3>
          {opened && merged ? (
            <>
              <p className="mt-1.5">
                {count(opened.tracks.length, 'track')}, {count(opened.crates.length, 'crate')}
                {opened.audioBytes > 0 && `, ${size(opened.audioBytes)} of audio`}
                {opened.savedAt > 0 && <span className="text-muted"> from {day(opened.savedAt)}</span>}
              </p>
              {absent > 0 && <p className="mt-1.5 text-xs text-red-300">{count(absent, 'track')} in it {absent === 1 ? 'has' : 'have'} no audio.</p>}
              {restoring ? (
                <p role="status" className="mt-4 text-muted">Restoring, {Math.round(progress * 100)}%. Keep Earworm open.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  <button type="button" className="btn choice" onClick={() => void run({ tracks: opened.tracks, crates: opened.crates })}>
                    <span>Replace my library</span>
                    <span className="text-xs font-normal text-muted">
                      Goes back to exactly what the backup holds.{lost > 0 && <span className="text-red-300"> Deletes {count(lost, 'track')} that {lost === 1 ? 'isn’t' : 'aren’t'} in it.</span>}
                    </span>
                  </button>
                  <button type="button" className="btn choice" onClick={() => void run(merged)}>
                    <span>Add what’s missing</span>
                    <span className="text-xs font-normal text-muted">Adds {count(added, 'track')} and keeps everything here as it is.</span>
                  </button>
                  <button type="button" className="btn btn-quiet w-full" onClick={() => setOpened(null)}>Cancel</button>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="mt-1.5 text-muted">You’ll see what’s inside before anything changes.</p>
              <label className="btn mt-4 w-full cursor-pointer focus-within:border-amber">
                <FolderOpen size={16} /> Choose a backup file
                {/* Android's picker hides zips from some apps when a type is asked for, so any file can be chosen. */}
                <input
                  type="file"
                  accept={TOUCH ? undefined : '.zip'}
                  className="sr-only"
                  onChange={(e) => {
                    void open(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </>
          )}
          <div aria-live="polite" className="mt-2.5 text-xs">
            {restoreError ? <p className="text-red-300">{restoreError}</p> : restored && <p className="text-emerald-300">{restored}</p>}
          </div>
        </section>
      </div>
    </dialog>
  );
}
