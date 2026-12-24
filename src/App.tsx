import { LayoutGrid, List, Menu, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { preload } from './audio/load';
import { AddTrackModal } from './components/AddTrackModal';
import { BackupDialog } from './components/BackupDialog';
import { CrateMenu } from './components/CrateMenu';
import { FilterBar } from './components/FilterBar';
import { PhonePlayer } from './components/PhonePlayer';
import { PlayerBar } from './components/PlayerBar';
import { Sidebar } from './components/Sidebar';
import { TrackCard } from './components/TrackCard';
import { TrackDetailDrawer } from './components/TrackDetailDrawer';
import { IconButton } from './components/ui';
import { seedCrates, seedTracks } from './data/seed';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useBackButton } from './hooks/useBackButton';
import { useInstall } from './hooks/useInstall';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useMedia } from './hooks/useMedia';
import { useMediaSession } from './hooks/useMediaSession';
import { deleteBlob } from './lib/audioStore';
import type { Library } from './lib/backup';
import { TOUCH } from './lib/device';
import { NO_FILTERS, activeFilterCount, matches } from './lib/filter';
import { uid } from './lib/format';
import type { Crate, Filters, Layout, Track, View } from './types';

type Modal = { mode: 'add'; file?: File } | { mode: 'edit'; id: string } | { mode: 'backup' } | null;

export function App() {
  const [notice, setNotice] = useState<string | null>(null);
  const storageFull = useCallback(() => setNotice('Your browser wouldn’t save that change. Free up some storage, or it will be lost when you close this tab.'), []);

  const [tracks, setTracks] = useLocalStorage<Track[]>('earworm.tracks', seedTracks, storageFull);
  const [crates, setCrates] = useLocalStorage<Crate[]>('earworm.crates', seedCrates, storageFull);
  const [layout, setLayout] = useLocalStorage<Layout>('earworm.layout', () => 'grid');
  const [collapsed, setCollapsed] = useLocalStorage('earworm.sidebarCollapsed', () => false);

  const [view, setView] = useState<View>({ kind: 'all' });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  const [openId, setOpenId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [lastBackup, setLastBackup] = useLocalStorage<number | null>('earworm.lastBackup', () => null);
  const search = useRef<HTMLInputElement>(null);
  // A phone on its side is wide, but far too short for the full player.
  const phone = useMedia('(max-width: 767px), (pointer: coarse) and (max-height: 500px)');
  const { install, update } = useInstall();

  const updateTrack = useCallback((id: string, patch: Partial<Track>) => setTracks((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t))), [setTracks]);
  const player = useAudioPlayer(tracks, updateTrack);
  useMediaSession(player);
  useBackButton(openId !== null, () => setOpenId(null));
  useBackButton(mobileMenu, () => setMobileMenu(false));

  const crate = view.kind === 'crate' ? crates.find((c) => c.id === view.id) : undefined;
  const inView = useMemo(() => {
    if (view.kind === 'pinned') return tracks.filter((t) => t.favorite);
    if (view.kind === 'crate') return (crate?.trackIds ?? []).flatMap((id) => tracks.find((t) => t.id === id) ?? []);
    return [...tracks].sort((a, b) => b.addedAt - a.addedAt);
  }, [tracks, view, crate]);
  const visible = useMemo(() => inView.filter((t) => matches(t, filters)), [inView, filters]);
  const knownMoods = useMemo(() => [...new Set(tracks.flatMap((t) => t.moods))].sort(), [tracks]);
  const opened = tracks.find((t) => t.id === openId);

  const playFromView = (id: string, at?: number) => {
    const ids = visible.map((t) => t.id);
    void player.play(id, { queue: ids.includes(id) ? ids : [id], at });
  };
  const playOrToggle = (id: string) => (player.trackId === id ? player.toggle() : playFromView(id));
  const startFirst = () => visible[0] && playFromView(visible[0].id);

  const changeView = (next: View) => {
    setView(next);
    setFilters(NO_FILTERS);
    setMobileMenu(false);
  };

  const createCrate = (name: string, trackId?: string) => {
    const id = uid();
    setCrates((all) => [...all, { id, name, trackIds: trackId ? [trackId] : [], createdAt: Date.now() }]);
    return id;
  };
  const toggleInCrate = (crateId: string, trackId: string) =>
    setCrates((all) => all.map((c) => (c.id !== crateId ? c : { ...c, trackIds: c.trackIds.includes(trackId) ? c.trackIds.filter((t) => t !== trackId) : [...c.trackIds, trackId] })));
  const dropInCrate = (crateId: string, trackId: string) =>
    setCrates((all) => all.map((c) => (c.id !== crateId || c.trackIds.includes(trackId) ? c : { ...c, trackIds: [...c.trackIds, trackId] })));

  const discardAudio = (track: Track) => {
    if (track.source.kind === 'file') deleteBlob(track.source.blobId).catch(() => setNotice('The track is gone, but its audio file couldn’t be cleared from browser storage.'));
  };

  const saveTrack = (track: Track) => {
    const old = tracks.find((t) => t.id === track.id);
    if (old) {
      if (old.source.kind === 'file' && !(track.source.kind === 'file' && track.source.blobId === old.source.blobId)) discardAudio(old);
      setTracks((all) => all.map((t) => (t.id === track.id ? track : t)));
    } else {
      setTracks((all) => [track, ...all]);
      if (crate) dropInCrate(crate.id, track.id);
      else setView({ kind: 'all' });
      setFilters(NO_FILTERS);
    }
    setOpenId(track.id);
    setModal(null);
  };

  const deleteTrack = (track: Track) => {
    setTracks((all) => all.filter((t) => t.id !== track.id));
    setCrates((all) => all.map((c) => ({ ...c, trackIds: c.trackIds.filter((id) => id !== track.id) })));
    setOpenId(null);
    discardAudio(track);
  };

  const library = useMemo<Library>(() => ({ tracks, crates }), [tracks, crates]);
  const replaceLibrary = (next: Library) => {
    // Written here first, because the usual saving can only warn once it's too late to go back.
    try {
      localStorage.setItem('earworm.tracks', JSON.stringify(next.tracks));
      localStorage.setItem('earworm.crates', JSON.stringify(next.crates));
    } catch (e) {
      localStorage.setItem('earworm.tracks', JSON.stringify(tracks));
      localStorage.setItem('earworm.crates', JSON.stringify(crates));
      throw e;
    }
    setTracks(next.tracks);
    setCrates(next.crates);
    setOpenId(null);
    changeView({ kind: 'all' });
  };

  // Shortcuts read the newest handlers from here, so the listeners are attached once.
  const actions = useRef({ player, startFirst, closeDrawer: () => {} });
  actions.current = {
    player,
    startFirst,
    closeDrawer: () => (mobileMenu ? setMobileMenu(false) : setOpenId(null)),
  };
  useEffect(() => {
    // Space plays or pauses even right after clicking a button. It only presses a button that was reached with Tab.
    let tabbing = false;
    const onPointer = () => (tabbing = false);
    const takesSpace = (el: HTMLElement) => tabbing && el.closest('button, summary, a') !== null;
    const blocked = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.closest('textarea, select, [contenteditable], input:not([type=range])') !== null;
      return typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], :popover-open') !== null;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabbing = true;
      if (blocked(e)) return;
      const { player: p, startFirst: first, closeDrawer } = actions.current;
      if (e.key === ' ') {
        if (takesSpace(e.target as HTMLElement)) return;
        e.preventDefault();
        if (e.repeat) return;
        if (p.trackId) p.toggle();
        else first();
      } else if (e.key === '/') {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      } else if (e.key === 'Escape') closeDrawer();
      else if (e.repeat) return;
      else if (e.key === 'l' || e.key === 'L') p.toggleLoop();
      else if (e.key === '[') p.markLoop('a');
      else if (e.key === ']') p.markLoop('b');
    };
    // Firefox presses buttons when Space is released, so that has to be stopped as well.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' && !blocked(e) && !takesSpace(e.target as HTMLElement)) e.preventDefault();
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Have the first record cued up before anyone presses play.
  useEffect(() => {
    if (visible[0]) preload(visible[0]);
    // Only on launch; after that the player prepares whatever is next in its queue.
  }, []);

  // Dropping an audio file anywhere opens the add form with it.
  useEffect(() => {
    const hasFile = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
    const onOver = (e: DragEvent) => hasFile(e) && e.preventDefault();
    const onDrop = (e: DragEvent) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file) setModal((m) => m ?? { mode: 'add', file });
    };
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const crateMenu = (t: Track) => <CrateMenu trackId={t.id} trackTitle={t.title} crates={crates} onToggle={toggleInCrate} onCreate={(name, id) => void createCrate(name, id)} />;

  const layoutSwitch = (
    <div role="group" aria-label="Layout" className="flex rounded-md border border-edge p-0.5 max-md:border-0 max-md:p-0">
      <IconButton label="Grid view" active={layout === 'grid'} onClick={() => setLayout('grid')}>
        <LayoutGrid size={16} />
      </IconButton>
      <IconButton label="List view" active={layout === 'list'} onClick={() => setLayout('list')}>
        <List size={16} />
      </IconButton>
    </div>
  );

  const heading = view.kind === 'all' ? 'The Crate' : view.kind === 'pinned' ? 'Pinned Earworms' : (crate?.name ?? 'Crate');
  const filterCount = activeFilterCount(filters);
  const narrowed = filterCount > 0 || filters.query.trim() !== '';
  const empty = narrowed
    ? { text: 'Nothing in here matches that search.', action: 'Clear search and filters', run: () => setFilters(NO_FILTERS) }
    : view.kind === 'pinned'
      ? { text: 'No pinned tracks yet. Use the pin on any record to keep it here.', action: 'Browse The Crate', run: () => changeView({ kind: 'all' }) }
      : view.kind === 'crate'
        ? { text: `This crate is empty. ${TOUCH ? 'Use' : 'Drag records onto its name in the sidebar, or use'} the folder button on a record.`, action: 'Browse The Crate', run: () => changeView({ kind: 'all' }) }
        : { text: 'The crate is empty. Add the first track that won’t leave your head.', action: 'Add track', run: () => setModal({ mode: 'add' }) };

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <div className="relative flex min-h-0 flex-1">
        <Sidebar
          view={view}
          crates={crates}
          total={tracks.length}
          pinned={tracks.filter((t) => t.favorite).length}
          collapsed={collapsed}
          onCollapse={setCollapsed}
          mobileOpen={mobileMenu}
          onMobileClose={() => setMobileMenu(false)}
          onView={changeView}
          onAddTrack={() => {
            setMobileMenu(false);
            setModal({ mode: 'add' });
          }}
          onCreateCrate={(name) => changeView({ kind: 'crate', id: createCrate(name) })}
          onRenameCrate={(id, name) => setCrates((all) => all.map((c) => (c.id === id ? { ...c, name } : c)))}
          onDeleteCrate={(id) => {
            setCrates((all) => all.filter((c) => c.id !== id));
            if (view.kind === 'crate' && view.id === id) changeView({ kind: 'all' });
          }}
          onDropTrack={dropInCrate}
          onBackup={() => {
            setMobileMenu(false);
            setModal({ mode: 'backup' });
          }}
          onInstall={install}
        />

        <main className="@container min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-7xl px-4 pb-8 md:px-6">
            <header className="sticky top-0 z-15 -mx-4 flex h-16 items-center gap-2 bg-vinyl px-4 md:-mx-6 md:gap-3 md:px-6">
              <IconButton label="Open menu" className="md:hidden" onClick={() => setMobileMenu(true)}>
                <Menu size={20} />
              </IconButton>
              <label className="relative min-w-0 flex-1 md:max-w-md">
                <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                <input
                  ref={search}
                  type="search"
                  className="field bg-card pl-9"
                  placeholder={phone ? 'Search' : 'Search titles, artists, notes'}
                  aria-label="Search"
                  aria-keyshortcuts="/"
                  value={filters.query}
                  onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return;
                    e.stopPropagation();
                    e.currentTarget.blur();
                  }}
                />
                {!filters.query && !TOUCH && <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-edge px-1.5 font-mono text-xs text-muted md:block">/</kbd>}
              </label>
              <button
                type="button"
                aria-expanded={showFilters}
                aria-label={`Filters${filterCount ? `, ${filterCount} on` : ''}`}
                className={`btn ml-auto ${filterCount ? 'border-amber' : ''}`}
                onClick={() => setShowFilters(!showFilters)}
              >
                <SlidersHorizontal size={16} />
                <span className="hidden @lg:inline">Filters</span>
                {filterCount > 0 && <span className="font-mono text-xs text-amber">{filterCount}</span>}
              </button>
              {phone ? (
                <button type="button" aria-label="Add track" className="btn btn-primary px-3" onClick={() => setModal({ mode: 'add' })}>
                  <Plus size={18} />
                </button>
              ) : (
                layoutSwitch
              )}
            </header>

            <div className="mt-3 mb-5 flex items-baseline gap-3 max-md:mt-1 max-md:mb-3">
              <h1 className="truncate text-3xl font-bold tracking-tight">{heading}</h1>
              <span className="font-mono text-sm whitespace-nowrap text-muted" aria-live="polite">
                {narrowed ? `${visible.length} of ${inView.length}` : `${inView.length} ${inView.length === 1 ? 'record' : 'records'}`}
              </span>
              {phone && <div className="-mr-2 ml-auto self-center">{layoutSwitch}</div>}
            </div>

            {showFilters && inView.length > 0 && <FilterBar tracks={inView} filters={filters} onChange={setFilters} />}

            {visible.length === 0 ? (
              <div className="py-20 text-center">
                <p className="mx-auto max-w-sm text-muted">{empty.text}</p>
                <button type="button" className="btn mt-4" onClick={empty.run}>{empty.action}</button>
              </div>
            ) : (
              <ul className={layout === 'grid' ? 'mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,13.5rem),1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3' : 'mt-3'}>
                {visible.map((t) => {
                  const current = player.trackId === t.id;
                  return (
                    <TrackCard
                      key={t.id}
                      track={t}
                      layout={layout}
                      current={current}
                      playing={current && player.status === 'playing'}
                      loading={current && player.status === 'loading'}
                      selected={openId === t.id}
                      onOpen={() => setOpenId(openId === t.id ? null : t.id)}
                      onPlay={() => playOrToggle(t.id)}
                      onPin={() => updateTrack(t.id, { favorite: !t.favorite })}
                      crateMenu={crateMenu(t)}
                    />
                  );
                })}
              </ul>
            )}
          </div>
        </main>

        {opened && (
          <TrackDetailDrawer
            key={opened.id}
            track={opened}
            player={player}
            onPlay={(at) => playFromView(opened.id, at)}
            onUpdate={(patch) => updateTrack(opened.id, patch)}
            onEdit={() => setModal({ mode: 'edit', id: opened.id })}
            onDelete={() => deleteTrack(opened)}
            onClose={() => setOpenId(null)}
            crateMenu={crateMenu(opened)}
          />
        )}
      </div>

      {notice && (
        <div role="alert" className="flex items-center gap-4 border-t border-line bg-raised px-4 py-2.5">
          <p className="mr-auto">{notice}</p>
          <button type="button" className="btn btn-quiet py-1" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}
      {update && (
        <div role="status" className="flex items-center gap-4 border-t border-line bg-raised px-4 py-2.5">
          <p className="mr-auto">A new version of Earworm is ready.</p>
          <button type="button" className="btn py-1" onClick={update}>Update</button>
        </div>
      )}
      {phone ? <PhonePlayer player={player} onStart={startFirst} onOpenTrack={setOpenId} /> : <PlayerBar player={player} onStart={startFirst} onOpenTrack={setOpenId} />}

      {modal?.mode === 'backup' && (
        <BackupDialog library={library} lastBackup={lastBackup} onBackedUp={() => setLastBackup(Date.now())} onRestore={replaceLibrary} onClose={() => setModal(null)} />
      )}
      {modal && modal.mode !== 'backup' && (
        <AddTrackModal
          track={modal.mode === 'edit' ? tracks.find((t) => t.id === modal.id) : undefined}
          initialFile={modal.mode === 'add' ? modal.file : undefined}
          knownMoods={knownMoods}
          onSave={saveTrack}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
