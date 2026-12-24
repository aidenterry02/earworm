import { Check, FolderPlus, Plus } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { TOUCH } from '../lib/device';
import type { Crate } from '../types';

interface CrateMenuProps {
  trackId: string;
  trackTitle: string;
  crates: Crate[];
  onToggle: (crateId: string, trackId: string) => void;
  onCreate: (name: string, trackId: string) => void;
  className?: string;
}

const WIDTH = TOUCH ? 260 : 224;
const ROW = TOUCH ? 44 : 32;

/** Button with a pop-up list of crates to file a track into. */
export function CrateMenu({ trackId, trackTitle, crates, onToggle, onCreate, className = '' }: CrateMenuProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [place, setPlace] = useState({ left: 0, top: 0 });

  const position = () => {
    const r = button.current!.getBoundingClientRect();
    const height = popup.current?.offsetHeight || (TOUCH ? 132 : 116) + Math.min(crates.length, TOUCH ? 4 : 6) * ROW;
    setPlace({
      left: Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8)),
      top: Math.max(8, r.bottom + 4 + height > window.innerHeight ? Math.min(r.top, window.innerHeight - 4) - height - 4 : r.bottom + 4),
    });
  };

  // Typing a new crate's name brings up the phone's keyboard, which can cover the menu.
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  });

  const label = `File “${trackTitle}” in a crate`;
  return (
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={label}
        title="Add to crate"
        className={`inline-flex size-8 shrink-0 pointer-coarse:size-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-ink ${className}`}
      >
        <FolderPlus size={16} />
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        onBeforeToggle={(e) => e.newState === 'open' && position()}
        onToggle={(e) => setOpen(e.newState === 'open')}
        style={{ ...place, width: WIDTH }}
        className="fixed inset-auto m-0 rounded-md font-sans border border-edge bg-raised p-1.5 text-ink shadow-2xl shadow-black"
      >
        {open && (
          <>
            <p className="px-2 pt-1 pb-1.5 text-xs text-muted">Keep in</p>
            <div className="max-h-48 overflow-y-auto">
              {crates.map((c) => {
                const inside = c.trackIds.includes(trackId);
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="checkbox"
                    aria-checked={inside}
                    onClick={() => onToggle(c.id, trackId)}
                    className="flex h-8 w-full items-center gap-2 pointer-coarse:h-11 rounded px-2 text-left text-sm hover:bg-edge"
                  >
                    <span className={`flex size-4 items-center justify-center rounded-sm border ${inside ? 'border-amber bg-amber text-vinyl' : 'border-zinc-500'}`}>
                      {inside && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
            <form
              className="mt-1.5 flex gap-1.5 border-t border-edge pt-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                onCreate(name.trim(), trackId);
                setName('');
              }}
            >
              <input className="field py-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="New crate" aria-label="New crate name" maxLength={40} />
              <button type="submit" aria-label="Create crate" title="Create crate" disabled={!name.trim()} className="btn shrink-0 px-2 py-1.5">
                <Plus size={16} />
              </button>
            </form>
          </>
        )}
      </div>
    </span>
  );
}
