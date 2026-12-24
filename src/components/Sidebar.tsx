import { Archive, Check, Disc3, HardDriveDownload, MonitorDown, PanelLeftClose, PanelLeftOpen, Pencil, Pin, Plus, Trash2, X } from 'lucide-react';
import { useState, type DragEvent, type ReactNode } from 'react';
import type { Crate, View } from '../types';
import { TRACK_DRAG } from './TrackCard';
import { IconButton } from './ui';

interface SidebarProps {
  view: View;
  crates: Crate[];
  total: number;
  pinned: number;
  collapsed: boolean;
  onCollapse: (collapsed: boolean) => void;
  /** Phone layout: the sidebar slides over the page. */
  mobileOpen: boolean;
  onMobileClose: () => void;
  onView: (view: View) => void;
  onAddTrack: () => void;
  onCreateCrate: (name: string) => void;
  onRenameCrate: (id: string, name: string) => void;
  onDeleteCrate: (id: string) => void;
  onDropTrack: (crateId: string, trackId: string) => void;
  onBackup: () => void;
  /** Missing when the browser can't install the app, or already has. */
  onInstall: (() => void) | null;
}

function NameForm({ initial = '', label, onSave, onCancel }: { initial?: string; label: string; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial);
  return (
    <form
      className="flex items-center gap-1 py-0.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name.trim());
        else onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onCancel();
      }}
    >
      <input autoFocus className="field min-w-0 px-2 py-1.5" value={name} onChange={(e) => setName(e.target.value)} aria-label={label} placeholder={label} maxLength={40} />
      <button type="submit" aria-label="Save" title="Save" className="flex size-7 shrink-0 items-center justify-center rounded pointer-coarse:size-11 text-amber hover:bg-raised">
        <Check size={16} />
      </button>
      <button type="button" aria-label="Cancel" title="Cancel" onClick={onCancel} className="flex size-7 shrink-0 items-center justify-center rounded pointer-coarse:size-11 text-muted hover:bg-raised">
        <X size={16} />
      </button>
    </form>
  );
}

export function Sidebar(props: SidebarProps) {
  const { view, crates, total, pinned, collapsed, onCollapse, mobileOpen, onMobileClose, onView, onAddTrack } = props;
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  // The slide-over always shows labels, whatever the desktop setting.
  const slim = collapsed && !mobileOpen;

  const row = (key: string, active: boolean, icon: ReactNode, label: string, count: number | null, onClick: () => void) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={slim ? [label, count].filter((x) => x !== null).join(', ') : undefined}
      title={slim ? label : undefined}
      className={`flex h-9 w-full min-w-0 shrink-0 pointer-coarse:h-12 items-center gap-3 rounded-md px-2.5 text-left transition-colors ${active ? 'bg-raised text-ink' : 'text-muted hover:bg-raised/60 hover:text-ink'} ${slim ? 'justify-center' : ''}`}
    >
      <span className={`shrink-0 ${active ? 'text-amber' : ''}`}>{icon}</span>
      {!slim && (
        <>
          <span className="truncate">{label}</span>
          <span className="ml-auto font-mono text-xs text-muted">{count}</span>
        </>
      )}
    </button>
  );

  const dropProps = (crate: Crate) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(TRACK_DRAG)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy' as const;
      setDropTarget(crate.id);
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: DragEvent) => {
      const id = e.dataTransfer.getData(TRACK_DRAG);
      setDropTarget(null);
      if (!id) return;
      e.preventDefault();
      props.onDropTrack(crate.id, id);
    },
  });

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/70 md:hidden" onClick={onMobileClose} aria-hidden="true" />}
      <nav
        aria-label="Library"
        className={`${mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex w-72' : 'hidden md:flex'} ${slim ? 'md:w-15' : 'md:w-60'} shrink-0 flex-col border-r border-line bg-card md:static md:z-auto`}
      >
        <div className={`flex h-16 shrink-0 items-center ${slim ? 'justify-center' : 'justify-between pr-3 pl-4'}`}>
          {!slim && (
            <span className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-7" />
              Earworm
            </span>
          )}
          <IconButton label={slim ? 'Expand sidebar' : 'Collapse sidebar'} className="max-md:hidden" onClick={() => onCollapse(!collapsed)}>
            {slim ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </IconButton>
          {mobileOpen && (
            <IconButton label="Close menu" className="md:hidden" onClick={onMobileClose}>
              <X size={18} />
            </IconButton>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
          <button type="button" onClick={onAddTrack} aria-label="Add track" title="Add track" className={`btn btn-primary mb-4 ${slim ? 'px-0' : 'mx-1'}`}>
            <Plus size={16} />
            {!slim && 'Add track'}
          </button>

          {row('all', view.kind === 'all', <Disc3 size={18} />, 'The Crate', total, () => onView({ kind: 'all' }))}
          {row('pinned', view.kind === 'pinned', <Pin size={18} />, 'Pinned Earworms', pinned, () => onView({ kind: 'pinned' }))}

          <div className={`mt-5 mb-1 flex h-8 items-center ${slim ? 'justify-center border-t border-line pt-3' : 'justify-between pl-2.5'}`}>
            {!slim && <h2 className="text-xs font-medium text-muted">Your crates</h2>}
            <IconButton
              label="New crate"
              onClick={() => {
                if (slim) onCollapse(false);
                setCreating(true);
              }}
            >
              <Plus size={16} />
            </IconButton>
          </div>

          {creating && !slim && (
            <NameForm
              label="Crate name"
              onCancel={() => setCreating(false)}
              onSave={(name) => {
                props.onCreateCrate(name);
                setCreating(false);
              }}
            />
          )}

          {crates.map((crate) => {
            if (editing === crate.id && !slim) {
              return (
                <NameForm
                  key={crate.id}
                  initial={crate.name}
                  label="Crate name"
                  onCancel={() => setEditing(null)}
                  onSave={(name) => {
                    props.onRenameCrate(crate.id, name);
                    setEditing(null);
                  }}
                />
              );
            }
            if (deleting === crate.id && !slim) {
              return (
                <div key={crate.id} className="my-1 rounded-md bg-raised p-2.5 text-xs">
                  <p>Delete “{crate.name}”? Its tracks stay in The Crate.</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="btn px-2 py-1 text-xs text-red-300"
                      onClick={() => {
                        props.onDeleteCrate(crate.id);
                        setDeleting(null);
                      }}
                    >
                      Delete crate
                    </button>
                    <button type="button" autoFocus className="btn btn-quiet px-2 py-1 text-xs" onClick={() => setDeleting(null)}>
                      Keep
                    </button>
                  </div>
                </div>
              );
            }
            const active = view.kind === 'crate' && view.id === crate.id;
            return (
              <div key={crate.id} {...dropProps(crate)} className={`group/crate relative rounded-md ${dropTarget === crate.id ? 'bg-raised ring-2 ring-amber' : ''}`}>
                {row(crate.id, active, <Archive size={18} />, crate.name, crate.trackIds.length, () => onView({ kind: 'crate', id: crate.id }))}
                {!slim && (
                  <span className={`absolute inset-y-0 right-0 items-center rounded-r-md bg-raised pr-0.5 group-focus-within/crate:flex group-hover/crate:flex ${active ? 'flex md:hidden' : 'hidden'}`}>
                    <IconButton label={`Rename ${crate.name}`} onClick={() => setEditing(crate.id)}>
                      <Pencil size={14} />
                    </IconButton>
                    <IconButton label={`Delete ${crate.name}`} onClick={() => setDeleting(crate.id)}>
                      <Trash2 size={14} />
                    </IconButton>
                  </span>
                )}
              </div>
            );
          })}
          {!slim && !creating && crates.length === 0 && <p className="px-2.5 text-xs text-muted">Make a crate for a set, a mood or samples to flip.</p>}
        </div>

        <div className="shrink-0 border-t border-line px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          {props.onInstall && row('install', false, <MonitorDown size={18} />, 'Install app', null, props.onInstall)}
          {row('backup', false, <HardDriveDownload size={18} />, 'Back up and restore', null, props.onBackup)}
        </div>
      </nav>
    </>
  );
}
