import { useEffect, useState } from 'react';
import { Music2, Play, Plus, Search } from 'lucide-react';
import type { Track } from '@my-spotify/shared';
import { usePlayerStore } from '../stores/usePlayerStore';

interface InstantSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function InstantSearchModal({ open, onClose }: InstantSearchModalProps) {
  const { playTrack, playNextInQueue } = usePlayerStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mode, setMode] = useState<'play' | 'queue'>('play');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const url = query.trim()
          ? `/api/tracks?q=${encodeURIComponent(query.trim())}&limit=30`
          : '/api/tracks?limit=20';
        const res = await fetch(url, { signal: controller.signal });
        if (res.ok) {
          const data = (await res.json()) as { tracks: Track[] };
          setResults(data.tracks);
          setSelectedIndex(0);
        }
      } catch {
        // Ignore aborted fetches
      }
    }, 50);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  if (!open) return null;

  const executeTrack = (track: Track) => {
    if (mode === 'play') {
      void playTrack(track, results);
    } else {
      playNextInQueue(track);
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setMode((m) => (m === 'play' ? 'queue' : 'play'));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) =>
        results.length ? (i - 1 + results.length) % results.length : 0,
      );
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      executeTrack(results[selectedIndex]);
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
        className="pixel-box w-full max-w-xl overflow-hidden rounded-xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center gap-2.5 border-b px-3.5 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Instant search songs, artists, albums..."
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--fg)' }}
          />
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'play' ? 'queue' : 'play'))}
            className="shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold"
            style={{
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            Tab: {mode === 'play' ? 'Play Now' : 'Play Next'}
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
              No tracks matched
            </div>
          ) : (
            results.map((track, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={track.id}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeTrack(track)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition"
                  style={{
                    backgroundColor: active ? 'var(--selection)' : 'transparent',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                    >
                      {track.coverUrl ? (
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Music2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{track.title}</div>
                      <div className="truncate text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                        {track.artist} &bull; {track.album}
                      </div>
                    </div>
                  </div>
                  <span style={{ color: 'var(--accent)' }}>
                    {mode === 'play' ? (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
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
