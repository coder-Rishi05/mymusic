import { useEffect, useMemo, useState } from 'react';
import { Command, Palette, Play, Monitor, Settings, ListMusic, Search } from 'lucide-react';
import { useThemeStore } from '../stores/useThemeStore';
import { usePlayerStore } from '../stores/usePlayerStore';

interface PaletteAction {
  id: string;
  label: string;
  category: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (nav: 'home' | 'search' | 'library') => void;
  onOpenSettings: () => void;
  onToggleQueue: () => void;
  onOpenInstantSearch: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onOpenSettings,
  onToggleQueue,
  onOpenInstantSearch,
}: CommandPaletteProps) {
  const { themes, config, setTheme, setPixelMode, updateAppearance } = useThemeStore();
  const { togglePlay, playNext, playPrev, toggleShuffle } = usePlayerStore();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const actions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      {
        id: 'play-pause',
        label: 'Play / Pause Current Track',
        category: 'Playback',
        run: () => void togglePlay(),
      },
      {
        id: 'next-track',
        label: 'Next Track',
        category: 'Playback',
        run: () => void playNext(false),
      },
      {
        id: 'prev-track',
        label: 'Previous Track',
        category: 'Playback',
        run: () => void playPrev(),
      },
      {
        id: 'toggle-shuffle',
        label: 'Toggle Shuffle',
        category: 'Playback',
        run: () => toggleShuffle(),
      },
      {
        id: 'nav-home',
        label: 'Go to Home',
        category: 'Navigation',
        run: () => onNavigate('home'),
      },
      {
        id: 'nav-search',
        label: 'Go to Search',
        category: 'Navigation',
        run: () => onNavigate('search'),
      },
      {
        id: 'nav-library',
        label: 'Go to Your Library',
        category: 'Navigation',
        run: () => onNavigate('library'),
      },
      {
        id: 'instant-search',
        label: 'Open Instant Search (Ctrl+P)',
        category: 'Navigation',
        run: onOpenInstantSearch,
      },
      {
        id: 'toggle-queue',
        label: 'Toggle Queue Drawer',
        category: 'View',
        run: onToggleQueue,
      },
      {
        id: 'open-settings',
        label: 'Open Settings & Live Theme Editor (Ctrl+,)',
        category: 'Preferences',
        run: onOpenSettings,
      },
      {
        id: 'toggle-crt',
        label: `${config.appearance.crtEffect.enabled ? 'Disable' : 'Enable'} CRT Scanline Effect`,
        category: 'Appearance',
        run: () =>
          updateAppearance({
            crtEffect: {
              ...config.appearance.crtEffect,
              enabled: !config.appearance.crtEffect.enabled,
            },
          }),
      },
      {
        id: 'toggle-particles',
        label: `${config.appearance.particlesEnabled ? 'Disable' : 'Enable'} Theme Particles`,
        category: 'Appearance',
        run: () => updateAppearance({ particlesEnabled: !config.appearance.particlesEnabled }),
      },
      {
        id: 'pixel-off',
        label: 'Pixel Mode: Off',
        category: 'Appearance',
        run: () => setPixelMode('off'),
      },
      {
        id: 'pixel-subtle',
        label: 'Pixel Mode: Subtle',
        category: 'Appearance',
        run: () => setPixelMode('subtle'),
      },
      {
        id: 'pixel-full',
        label: 'Pixel Mode: Full Retro',
        category: 'Appearance',
        run: () => setPixelMode('full'),
      },
    ];

    for (const theme of themes) {
      base.push({
        id: `theme-${theme.id}`,
        label: `Switch Theme: ${theme.name}`,
        category: 'Theme',
        run: () => setTheme(theme.id),
      });
    }

    return base;
  }, [
    themes,
    config.appearance.crtEffect,
    togglePlay,
    playNext,
    playPrev,
    toggleShuffle,
    onNavigate,
    onOpenInstantSearch,
    onToggleQueue,
    onOpenSettings,
    updateAppearance,
    setPixelMode,
    setTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) =>
        filtered.length ? (i - 1 + filtered.length) % filtered.length : 0,
      );
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].run();
      onClose();
    }
  };

  const iconForCategory = (cat: string) => {
    switch (cat) {
      case 'Theme':
        return <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />;
      case 'Playback':
        return <Play className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />;
      case 'Appearance':
        return <Monitor className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />;
      case 'View':
        return <ListMusic className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />;
      case 'Navigation':
        return <Search className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />;
      default:
        return <Settings className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-16"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="pixel-box w-full max-w-lg overflow-hidden rounded-xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center gap-2.5 border-b px-3.5 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <Command className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or theme name..."
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--fg)' }}
          />
          <kbd
            className="rounded border px-1.5 py-0.5 text-[10px]"
            style={{ borderColor: 'var(--border)', color: 'var(--fg-muted)' }}
          >
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
              No matching commands
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition"
                  style={{
                    backgroundColor: active ? 'var(--selection)' : 'transparent',
                    color: 'var(--fg)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    {iconForCategory(item.category)}
                    <span className="font-medium">{item.label}</span>
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
