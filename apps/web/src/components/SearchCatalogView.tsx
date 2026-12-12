import { useEffect, useState } from 'react';
import { Globe, Search } from 'lucide-react';
import type { AudioSource, Track } from '@my-spotify/shared';
import { usePlaylistStore } from '../stores/usePlaylistStore';
import { VirtualizedTrackList } from './VirtualizedTrackList';

interface SearchResponse {
  local: Track[];
  audius: Track[];
  jamendo: Track[];
  youtube: Track[];
  configured: {
    audius: boolean;
    jamendo: boolean;
    youtube: boolean;
  };
}

export function SearchCatalogView() {
  const { playlists } = usePlaylistStore();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | AudioSource>('all');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SearchResponse>({
    local: [],
    audius: [],
    jamendo: [],
    youtube: [],
    configured: { audius: true, jamendo: false, youtube: false },
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&source=${source}`,
          { signal: controller.signal },
        );
        if (res.ok) {
          setData((await res.json()) as SearchResponse);
        }
      } catch {
        // Ignore aborted or offline requests
      } finally {
        setLoading(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, source]);

  const mergedTracks: Track[] =
    source === 'local'
      ? data.local
      : source === 'audius'
        ? data.audius
        : source === 'jamendo'
          ? data.jamendo
          : source === 'youtube'
            ? data.youtube
            : [...data.local, ...data.audius, ...data.jamendo, ...data.youtube];

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: 'var(--fg-muted)' }}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Local, Audius (Ad-Free), Jamendo (CC), and YouTube..."
          className="pixel-box w-full rounded-lg border py-2.5 pl-9 pr-3 text-xs outline-none"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border)',
            color: 'var(--fg)',
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['all', 'All Sources'],
            ['local', 'Local'],
            ['audius', 'Audius (Ad-Free)'],
            ['jamendo', 'Jamendo (CC)'],
            ['youtube', 'YouTube (Official)'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSource(id)}
            className="pixel-box rounded-full border px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: source === id ? 'var(--accent)' : 'var(--bg-surface)',
              color: source === id ? 'var(--accent-fg)' : 'var(--fg)',
              borderColor: 'var(--border)',
            }}
          >
            {label}
          </button>
        ))}

        {loading && (
          <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
            <Globe className="h-3.5 w-3.5 animate-spin" /> Searching...
          </span>
        )}
      </div>

      {((source === 'jamendo' && !data.configured.jamendo) ||
        (source === 'youtube' && !data.configured.youtube)) && (
        <div
          className="pixel-box rounded-lg border p-3 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--fg-muted)' }}
        >
          {source === 'jamendo'
            ? 'Add a Jamendo Client ID in Settings → Library & Integrations to enable Jamendo search.'
            : 'Add a YouTube Data API v3 Key in Settings → Library & Integrations to search YouTube.'}
        </div>
      )}

      <VirtualizedTrackList tracks={mergedTracks} playlists={playlists} />
    </div>
  );
}
