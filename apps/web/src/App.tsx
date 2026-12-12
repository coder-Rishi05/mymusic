import { useEffect, useMemo, useState } from 'react';
import {
  Home,
  Search,
  Library,
  Palette,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Music2,
  Disc3,
  Heart,
  Plus,
  ListMusic,
  Sparkles,
  FolderPlus,
  RefreshCw,
  Command,
  Settings,
  Trash2,
  WifiOff,
  BarChart3,
  Mic2,
  Sliders,
  ChevronUp,
} from 'lucide-react';
import { useThemeStore } from './stores/useThemeStore';
import { usePlayerStore } from './stores/usePlayerStore';
import { useLibraryStore } from './stores/useLibraryStore';
import { usePlaylistStore } from './stores/usePlaylistStore';
import { useOfflineStore } from './stores/useOfflineStore';
import { useMediaSession } from './hooks/useMediaSession';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { CrtOverlay } from './components/CrtOverlay';
import { ParticleOverlay } from './components/ParticleOverlay';
import { CompanionCanvas } from './components/CompanionCanvas';
import { ToastContainer } from './components/ToastContainer';
import { ThemeQuickSwitcher } from './components/ThemeQuickSwitcher';
import { MacTitleBar } from './components/MacTitleBar';
import { CommandPalette } from './components/CommandPalette';
import { InstantSearchModal } from './components/InstantSearchModal';
import { SettingsModal } from './components/SettingsModal';
import { QueueDrawer, type StudioTab } from './components/QueueDrawer';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { VirtualizedTrackList } from './components/VirtualizedTrackList';
import { PlaylistCoverArt } from './components/PlaylistCoverArt';
import { SearchCatalogView } from './components/SearchCatalogView';
import { StatsView } from './components/StatsView';

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

type ActiveView =
  | { kind: 'home' }
  | { kind: 'search' }
  | { kind: 'library'; offlineOnly?: boolean }
  | { kind: 'likes' }
  | { kind: 'stats' }
  | { kind: 'playlist'; id: string };

export function App() {
  const { init, config, themes, configError, applyDynamicCover } = useThemeStore();
  const {
    tracks,
    trendingTracks,
    loading,
    scanning,
    searchQuery,
    scanSummary,
    fetchTracks,
    fetchTrending,
    setSearchQuery,
    scanLibrary,
    scanDefaultMusicFolder,
  } = useLibraryStore();

  const {
    playlists,
    activePlaylist,
    activePlaylistTracks,
    likedTracks,
    likedIds,
    homeFeed,
    fetchAll,
    createPlaylist,
    deletePlaylist,
    openPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,
    toggleLike,
    recordHistory,
  } = usePlaylistStore();

  const { offlineTracks, initOffline } = useOfflineStore();

  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
    error: playerError,
    playTrack,
    togglePlay,
    playNext,
    playPrev,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
  } = usePlayerStore();

  useMediaSession();

  const [themeOpen, setThemeOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [instantSearchOpen, setInstantSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'appearance' | 'companion' | 'library' | 'shortcuts'>('appearance');
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTab>('queue');
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [view, setView] = useState<ActiveView>({ kind: 'home' });
  const [folderInput, setFolderInput] = useState('');
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [desktopState, setDesktopState] = useState({ isMaximized: false, isMiniPlayer: false });

  useEffect(() => {
    void init();
    void fetchTracks();
    void fetchTrending();
    void fetchAll();
    void initOffline();
  }, [init, fetchTracks, fetchTrending, fetchAll, initOffline]);

  useEffect(() => {
    void applyDynamicCover(currentTrack?.coverUrl);
  }, [currentTrack?.coverUrl, applyDynamicCover]);

  useEffect(() => {
    if (currentTrack && isPlaying) {
      void recordHistory(currentTrack.id, 1);
    }
  }, [currentTrack?.id, isPlaying, recordHistory]);

  useEffect(() => {
    const bridge = window.myspotifyDesktop;
    if (!bridge?.isElectron) return;
    void bridge.getState().then(setDesktopState);
    const unsubState = bridge.onWindowStateChange(setDesktopState);
    const unsubMedia = bridge.onMediaKey((action) => {
      if (action === 'play-pause') void togglePlay();
      else if (action === 'next') void playNext(false);
      else if (action === 'prev') void playPrev();
    });
    return () => {
      unsubState();
      unsubMedia();
    };
  }, [togglePlay, playNext, playPrev]);

  const openStudioTab = (tab: StudioTab) => {
    if (studioOpen && studioTab === tab) {
      setStudioOpen(false);
    } else {
      setStudioTab(tab);
      setStudioOpen(true);
    }
  };

  const shortcutHandlers = useMemo(
    () => ({
      'command-palette': () => setPaletteOpen((v) => !v),
      'instant-search': () => setInstantSearchOpen((v) => !v),
      'open-settings': () => setSettingsOpen((v) => !v),
      'toggle-play': () => void togglePlay(),
      'toggle-queue': () => openStudioTab('queue'),
      'toggle-lyrics': () => openStudioTab('lyrics'),
    }),
    [togglePlay, studioOpen, studioTab],
  );

  useKeyboardShortcuts(config.shortcuts, shortcutHandlers);

  const activeTheme =
    themes.find((t) => t.id === config.appearance.theme)?.name ?? config.appearance.theme;

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void scanLibrary(folderInput);
    if (folderInput.trim()) setFolderInput('');
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const pl = await createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setCreatingPlaylist(false);
    if (pl) {
      await openPlaylist(pl.id);
      setView({ kind: 'playlist', id: pl.id });
    }
  };

  const handleReorderPlaylist = (fromIndex: number, toIndex: number) => {
    if (!activePlaylist) return;
    if (toIndex < 0 || toIndex >= activePlaylistTracks.length) return;
    const ids = activePlaylistTracks.map((t) => t.id);
    const [moved] = ids.splice(fromIndex, 1);
    ids.splice(toIndex, 0, moved);
    void reorderPlaylistTracks(activePlaylist.id, ids);
  };

  const displayedTracks =
    view.kind === 'likes'
      ? likedTracks
      : view.kind === 'playlist'
        ? activePlaylistTracks
        : view.kind === 'library' && view.offlineOnly
          ? offlineTracks
          : view.kind === 'home' && tracks.length === 0 && !searchQuery.trim()
            ? trendingTracks
            : tracks;

  const viewTitle =
    view.kind === 'search'
      ? 'Explore & Search'
      : view.kind === 'library'
        ? view.offlineOnly
          ? 'Offline Cached Tracks'
          : 'Your Local Library'
        : view.kind === 'likes'
          ? 'Liked Songs'
          : view.kind === 'stats'
            ? 'Listening Stats'
            : view.kind === 'playlist'
              ? activePlaylist?.name ?? 'Playlist'
              : 'Good Evening';

  const isElectron = Boolean(window.myspotifyDesktop?.isElectron);

  if (isElectron && desktopState.isMiniPlayer) {
    return (
      <div
        className="flex h-full flex-col overflow-hidden rounded-[12px] border"
        style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)', borderColor: 'var(--border)' }}
      >
        <CrtOverlay />
        <MacTitleBar isMiniPlayer={true} isMaximized={false} />
        <div className="flex flex-1 items-center justify-between gap-3 px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div
              className="pixel-box flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              {currentTrack?.coverUrl ? (
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Music2 className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold">
                {currentTrack?.title ?? 'MySpotify Ready'}
              </div>
              <div className="truncate text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                {currentTrack?.artist ?? activeTheme}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => void playPrev()} className="p-1" style={{ color: 'var(--fg-muted)' }}>
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={() => void togglePlay()}
              className="pixel-box flex h-9 w-9 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
            </button>
            <button onClick={() => void playNext(false)} className="p-1" style={{ color: 'var(--fg-muted)' }}>
              <SkipForward className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${
        isElectron && !desktopState.isMaximized ? 'rounded-[12px] border' : ''
      }`}
      style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)', borderColor: 'var(--border)' }}
    >
      <CrtOverlay />
      <ParticleOverlay />
      <CompanionCanvas />
      <ToastContainer />
      <MacTitleBar
        isMiniPlayer={desktopState.isMiniPlayer}
        isMaximized={desktopState.isMaximized}
      />

      {(configError || playerError) && (
        <div
          className="px-4 py-1.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--danger)', color: '#fff' }}
        >
          {configError ? `config.jsonc error: ${configError}` : playerError}
        </div>
      )}

      {/* Main Desktop + Mobile Shell */}
      <div className="flex min-h-0 flex-1 gap-2 p-0 md:p-2">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col gap-2 md:flex">
          <div
            className="pixel-box rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
          >
            <div className="mb-3 flex items-center justify-between px-2">
              <div className="flex items-center gap-2.5">
                <Disc3 className="h-6 w-6" style={{ color: 'var(--accent)' }} />
                <span className="text-base font-bold tracking-tight">MySpotify</span>
              </div>
              <button
                onClick={() => setSettingsOpen(true)}
                className="rounded-md p-1.5 hover:opacity-80"
                style={{ color: 'var(--fg-muted)' }}
                title="Settings (Ctrl+,)"
                aria-label="Open settings"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>

            <nav className="space-y-1">
              {[
                { kind: 'home' as const, icon: Home, label: 'Home' },
                { kind: 'search' as const, icon: Search, label: 'Search Catalogs' },
                { kind: 'library' as const, icon: Library, label: 'Your Library' },
                { kind: 'stats' as const, icon: BarChart3, label: 'Listening Stats' },
              ].map((item) => {
                const active = view.kind === item.kind;
                return (
                  <button
                    key={item.kind}
                    onClick={() => setView({ kind: item.kind })}
                    className="pixel-box flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--fg)' : 'var(--fg-muted)',
                    }}
                  >
                    <item.icon
                      className="h-4 w-4"
                      style={active ? { color: 'var(--accent)' } : undefined}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div
            className="pixel-box flex min-h-0 flex-1 flex-col rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--fg-muted)' }}
              >
                <ListMusic className="h-3.5 w-3.5" /> Playlists
              </span>
              <button
                onClick={() => setCreatingPlaylist((v) => !v)}
                className="rounded-md p-1 hover:opacity-80"
                style={{ color: 'var(--fg-muted)' }}
                aria-label="New playlist"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {creatingPlaylist && (
              <form onSubmit={(e) => void handleCreatePlaylist(e)} className="mb-2 flex gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Playlist name..."
                  className="pixel-box min-w-0 flex-1 rounded border px-2 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                  }}
                />
                <button
                  type="submit"
                  className="pixel-box rounded px-2 py-1 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Add
                </button>
              </form>
            )}

            <div className="flex-1 space-y-1 overflow-y-auto">
              <button
                onClick={() => setView({ kind: 'likes' })}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition"
                style={{
                  backgroundColor: view.kind === 'likes' ? 'var(--bg-surface)' : 'transparent',
                  color: view.kind === 'likes' ? 'var(--fg)' : 'var(--fg-muted)',
                }}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded"
                  style={{ backgroundColor: 'var(--selection)', color: 'var(--accent)' }}
                >
                  <Heart className="h-3.5 w-3.5 fill-current" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">Liked Songs</div>
                  <div className="text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                    {likedTracks.length} songs
                  </div>
                </div>
              </button>

              {playlists.map((pl) => {
                const isSelected = view.kind === 'playlist' && view.id === pl.id;
                return (
                  <button
                    key={pl.id}
                    onClick={() => {
                      void openPlaylist(pl.id);
                      setView({ kind: 'playlist', id: pl.id });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition"
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-surface)' : 'transparent',
                      color: isSelected ? 'var(--fg)' : 'var(--fg-muted)',
                    }}
                  >
                    <PlaylistCoverArt seed={pl.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{pl.name}</div>
                      <div className="text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                        {pl.trackCount} tracks
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              className="pixel-box mt-3 rounded-xl border p-3"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            >
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: 'var(--fg-muted)' }}
              >
                <span>Active Theme</span>
                <Sparkles className="h-3 w-3" style={{ color: 'var(--accent)' }} />
              </div>
              <div className="mt-0.5 truncate text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                {activeTheme}
              </div>
              <button
                onClick={() => setThemeOpen(true)}
                className="pixel-box mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Palette className="h-3.5 w-3.5" /> 1-Click Themes
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main
          className="pixel-box relative flex-1 overflow-y-auto border-0 md:rounded-xl md:border"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border)',
            backgroundImage:
              'linear-gradient(180deg, color-mix(in srgb, var(--accent) 18%, var(--bg-elevated)) 0%, var(--bg-elevated) 240px)',
          }}
        >
          <div className="p-4 sm:p-6">
            <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                {view.kind === 'playlist' && activePlaylist && (
                  <PlaylistCoverArt seed={activePlaylist.name} size="lg" />
                )}
                <div>
                  <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{viewTitle}</h1>
                  <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    Local + Audius + Jamendo + YouTube &bull; {offlineTracks.length} cached offline
                  </p>
                  {view.kind === 'playlist' && activePlaylist && (
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (activePlaylistTracks[0]) {
                            void playTrack(activePlaylistTracks[0], activePlaylistTracks);
                          }
                        }}
                        disabled={activePlaylistTracks.length === 0}
                        className="pixel-box flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" /> Play All
                      </button>
                      <button
                        onClick={() => {
                          void deletePlaylist(activePlaylist.id);
                          setView({ kind: 'home' });
                        }}
                        className="pixel-box flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs"
                        style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPaletteOpen(true)}
                  className="pixel-box hidden items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium sm:flex"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--fg-muted)',
                  }}
                >
                  <Command className="h-3.5 w-3.5" />
                  <span>Ctrl+K</span>
                </button>
                <button
                  onClick={() => void scanLibrary()}
                  disabled={scanning}
                  className="pixel-box flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--fg)',
                  }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{scanning ? 'Scanning...' : 'Rescan'}</span>
                </button>
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="pixel-box flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold md:hidden"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--fg)',
                  }}
                  aria-label="Open settings"
                >
                  <Settings className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setThemeOpen(true)}
                  className="pixel-box flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--fg)',
                  }}
                >
                  <Palette className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span className="hidden sm:inline">{activeTheme}</span>
                  <span className="sm:hidden">Themes</span>
                </button>
              </div>
            </header>

            {view.kind === 'search' ? (
              <SearchCatalogView
                onOpenSettings={() => {
                  setSettingsTab('library');
                  setSettingsOpen(true);
                }}
              />
            ) : view.kind === 'stats' ? (
              <StatsView />
            ) : (
              <>
                {view.kind === 'library' && (
                  <div className="mb-4 flex gap-2">
                    <button
                      onClick={() => setView({ kind: 'library', offlineOnly: false })}
                      className="pixel-box rounded-full border px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: !view.offlineOnly ? 'var(--accent)' : 'var(--bg-surface)',
                        color: !view.offlineOnly ? 'var(--accent-fg)' : 'var(--fg)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      All Local ({tracks.length})
                    </button>
                    <button
                      onClick={() => setView({ kind: 'library', offlineOnly: true })}
                      className="pixel-box flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: view.offlineOnly ? 'var(--accent)' : 'var(--bg-surface)',
                        color: view.offlineOnly ? 'var(--accent-fg)' : 'var(--fg)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <WifiOff className="h-3 w-3" /> Offline Cached ({offlineTracks.length})
                    </button>
                  </div>
                )}

                {view.kind === 'home' && homeFeed.recentlyPlayed.length > 0 && (
                  <section className="mb-5">
                    <h2
                      className="mb-2 text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--fg-muted)' }}
                    >
                      Recently Played
                    </h2>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                      {homeFeed.recentlyPlayed.slice(0, 4).map((t) => (
                        <button
                          key={t.id}
                          onClick={() => void playTrack(t, homeFeed.recentlyPlayed)}
                          className="pixel-box flex items-center gap-2.5 rounded-lg border p-2 text-left transition hover:brightness-110"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border)',
                          }}
                        >
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded"
                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                          >
                            {t.coverUrl ? (
                              <img
                                src={t.coverUrl}
                                alt={t.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Music2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold">{t.title}</div>
                            <div className="truncate text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                              {t.artist}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {(view.kind === 'home' || view.kind === 'library') && (
                  <div className="mb-4 grid gap-2.5 lg:grid-cols-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                        style={{ color: 'var(--fg-muted)' }}
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter local tracks (FTS5)..."
                        className="pixel-box w-full rounded-lg border py-2 pl-9 pr-3 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--fg)',
                        }}
                      />
                    </div>

                    <form onSubmit={handleScanSubmit} className="flex gap-2">
                      <input
                        type="text"
                        value={folderInput}
                        onChange={(e) => setFolderInput(e.target.value)}
                        placeholder="Add local music folder path (e.g. D:\Music)"
                        className="pixel-box flex-1 rounded-lg border px-3 py-2 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--fg)',
                        }}
                      />
                      <button
                        type="submit"
                        disabled={scanning}
                        className="pixel-box flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        <span>Add &amp; Scan</span>
                      </button>
                      <button
                        type="button"
                        disabled={scanning}
                        onClick={() => void scanDefaultMusicFolder()}
                        className="pixel-box rounded-lg border px-2.5 py-2 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--fg)',
                        }}
                        title="Auto-scan your OS Music folder"
                      >
                        My Music
                      </button>
                    </form>
                  </div>
                )}

                {view.kind === 'home' && tracks.length === 0 && trendingTracks.length > 0 && (
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
                      Trending Ad-Free Music (Audius — Ready to Play)
                    </span>
                    <span style={{ color: 'var(--accent)' }}>{trendingTracks.length} tracks</span>
                  </div>
                )}

                {scanSummary && (
                  <div
                    className="pixel-box mb-4 rounded-lg border px-3 py-2 text-xs"
                    style={{
                      backgroundColor: 'var(--selection)',
                      borderColor: 'var(--accent)',
                      color: 'var(--fg)',
                    }}
                  >
                    {scanSummary}
                  </div>
                )}

                {loading && displayedTracks.length === 0 ? (
                  <div className="py-12 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
                    Loading library...
                  </div>
                ) : (
                  <VirtualizedTrackList
                    tracks={displayedTracks}
                    playlists={playlists}
                    activePlaylistId={view.kind === 'playlist' ? view.id : undefined}
                    onRemoveFromPlaylist={
                      view.kind === 'playlist'
                        ? (trackId) => void removeTrackFromPlaylist(view.id, trackId)
                        : undefined
                    }
                    onReorderPlaylist={
                      view.kind === 'playlist' ? handleReorderPlaylist : undefined
                    }
                  />
                )}
              </>
            )}
          </div>
        </main>

        {/* Desktop Right Studio Drawer (Queue / Lyrics / EQ & Visualizer) */}
        <QueueDrawer
          open={studioOpen}
          tab={studioTab}
          onTabChange={setStudioTab}
          onClose={() => setStudioOpen(false)}
        />
      </div>

      {/* Persistent Player Bar */}
      <footer
        className="border-t px-3 py-2.5 sm:px-4"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          paddingBottom: 'calc(0.625rem + env(safe-area-inset-bottom))',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div
            onClick={() => {
              if (currentTrack && window.innerWidth < 768) {
                setNowPlayingOpen(true);
              }
            }}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 md:cursor-default"
          >
            <div
              className="pixel-box flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              {currentTrack?.coverUrl ? (
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Music2 className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold">
                {currentTrack?.title ?? 'Select a track to play'}
              </div>
              <div className="truncate text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                {currentTrack?.artist ?? activeTheme}
              </div>
            </div>
            {currentTrack && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleLike(currentTrack.id);
                }}
                className="ml-1 hidden p-1 sm:block"
                aria-label="Like track"
              >
                <Heart
                  className="h-4 w-4"
                  style={{
                    color: likedIds.has(currentTrack.id) ? 'var(--accent)' : 'var(--fg-muted)',
                    fill: likedIds.has(currentTrack.id) ? 'var(--accent)' : 'none',
                  }}
                />
              </button>
            )}
          </div>

          <div className="flex flex-1 flex-col items-center gap-1">
            <div className="flex items-center gap-3 sm:gap-4">
              <button
                onClick={toggleShuffle}
                className="hidden p-1 sm:block"
                style={{ color: shuffle ? 'var(--accent)' : 'var(--fg-muted)' }}
                aria-label="Shuffle"
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => void playPrev()}
                className="p-1"
                style={{ color: 'var(--fg-muted)' }}
                aria-label="Previous"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  if (!currentTrack && displayedTracks[0]) {
                    void playTrack(displayedTracks[0], displayedTracks);
                  } else {
                    void togglePlay();
                  }
                }}
                className="pixel-box flex h-8 w-8 items-center justify-center rounded-full transition hover:scale-105"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>
              <button
                onClick={() => void playNext(false)}
                className="p-1"
                style={{ color: 'var(--fg-muted)' }}
                aria-label="Next"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              {currentTrack && (
                <button
                  onClick={() => setNowPlayingOpen(true)}
                  className="p-1 md:hidden"
                  style={{ color: 'var(--fg-muted)' }}
                  aria-label="Expand player"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={cycleRepeat}
                className="hidden p-1 sm:block"
                style={{ color: repeat !== 'off' ? 'var(--accent)' : 'var(--fg-muted)' }}
                aria-label="Repeat"
              >
                {repeat === 'one' ? (
                  <Repeat1 className="h-3.5 w-3.5" />
                ) : (
                  <Repeat className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <div
              className="hidden w-full max-w-md items-center gap-2 text-[10px] sm:flex"
              style={{ color: 'var(--fg-muted)' }}
            >
              <span>{formatTime(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={Math.min(currentTime, duration || 100)}
                onChange={(e) => seek(Number(e.target.value))}
                disabled={!currentTrack}
                className="h-1 flex-1 cursor-pointer accent-[var(--accent)]"
                aria-label="Seek"
              />
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="hidden flex-1 items-center justify-end gap-2.5 md:flex">
            <button
              onClick={() => openStudioTab('lyrics')}
              className="hidden p-1 lg:block"
              style={{
                color: studioOpen && studioTab === 'lyrics' ? 'var(--accent)' : 'var(--fg-muted)',
              }}
              title="Synced Lyrics (L)"
              aria-label="Toggle lyrics"
            >
              <Mic2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => openStudioTab('eq')}
              className="hidden p-1 lg:block"
              style={{
                color: studioOpen && studioTab === 'eq' ? 'var(--accent)' : 'var(--fg-muted)',
              }}
              title="Equalizer & Visualizer"
              aria-label="Toggle equalizer"
            >
              <Sliders className="h-4 w-4" />
            </button>
            <button
              onClick={() => openStudioTab('queue')}
              className="hidden p-1 lg:block"
              style={{
                color: studioOpen && studioTab === 'queue' ? 'var(--accent)' : 'var(--fg-muted)',
              }}
              title="Toggle Queue (Q)"
              aria-label="Toggle queue"
            >
              <ListMusic className="h-4 w-4" />
            </button>
            <button onClick={toggleMute} className="p-1" style={{ color: 'var(--fg-muted)' }}>
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="h-1 w-24 cursor-pointer accent-[var(--accent)]"
              aria-label="Volume"
            />
          </div>
        </div>

        {/* Mobile Bottom Nav */}
        <nav
          className="mt-2 flex items-center justify-around border-t pt-2 md:hidden"
          style={{ borderColor: 'var(--border)' }}
        >
          {[
            { kind: 'home' as const, icon: Home, label: 'Home' },
            { kind: 'search' as const, icon: Search, label: 'Search' },
            { kind: 'library' as const, icon: Library, label: 'Library' },
            { kind: 'stats' as const, icon: BarChart3, label: 'Stats' },
          ].map((tab) => {
            const active = view.kind === tab.kind;
            return (
              <button
                key={tab.kind}
                onClick={() => setView({ kind: tab.kind })}
                className="flex flex-col items-center gap-0.5 text-[10px] font-medium"
                style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }}
              >
                <tab.icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </footer>

      <ThemeQuickSwitcher open={themeOpen} onClose={() => setThemeOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={(nav) => setView({ kind: nav })}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleQueue={() => openStudioTab('queue')}
        onOpenInstantSearch={() => setInstantSearchOpen(true)}
      />
      <InstantSearchModal
        open={instantSearchOpen}
        onClose={() => setInstantSearchOpen(false)}
      />
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsTab('appearance');
        }}
      />
      <NowPlayingSheet open={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
    </div>
  );
}
