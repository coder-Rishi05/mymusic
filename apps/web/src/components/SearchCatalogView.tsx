import { useEffect, useState } from 'react';
import { ExternalLink, Globe, KeyRound, Search } from 'lucide-react';
import type { AudioSource, Track } from '@my-spotify/shared';
import { usePlaylistStore } from '../stores/usePlaylistStore';
import { VirtualizedTrackList } from './VirtualizedTrackList';

interface SearchResponse {
  local: Track[];
  audius: Track[];
  archive: Track[];
  jamendo: Track[];
  youtube: Track[];
  configured: {
    audius: boolean;
    archive: boolean;
    jamendo: boolean;
    youtube: boolean;
  };
}

interface SearchCatalogViewProps {
  onOpenSettings: () => void;
}

export function SearchCatalogView({ onOpenSettings }: SearchCatalogViewProps) {
  const { playlists } = usePlaylistStore();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | AudioSource>('all');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SearchResponse>({
    local: [],
    audius: [],
    archive: [],
    jamendo: [],
    youtube: [],
    configured: { audius: true, archive: true, jamendo: false, youtube: false },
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
        : source === 'archive'
          ? data.archive
          : source === 'jamendo'
            ? data.jamendo
            : source === 'youtube'
              ? data.youtube
              : [
                  ...data.local,
                  ...data.audius,
                  ...data.archive,
                  ...data.jamendo,
                  ...data.youtube,
                ];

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
          placeholder="Search Local, Audius, Archive.org, Jamendo, or paste a YouTube URL..."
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
            ['archive', 'Archive.org (Ad-Free)'],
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

      {source === 'jamendo' && !data.configured.jamendo && (
        <div
          className="pixel-box flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border)',
            color: 'var(--fg-muted)',
          }}
        >
          <div className="space-y-0.5">
            <div className="font-semibold" style={{ color: 'var(--fg)' }}>
              Jamendo Client ID Required
            </div>
            <div>
              Get a free Client ID in 1 min at{' '}
              <a
                href="https://devportal.jamendo.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline"
                style={{ color: 'var(--accent)' }}
              >
                devportal.jamendo.com <ExternalLink className="h-3 w-3" />
              </a>{' '}
              and paste it in Settings.
            </div>
          </div>
          <button
            onClick={onOpenSettings}
            className="pixel-box flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <KeyRound className="h-3.5 w-3.5" /> Add Key in Settings
          </button>
        </div>
      )}

      {source === 'youtube' && !data.configured.youtube && (
        <div
          className="pixel-box flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border)',
            color: 'var(--fg-muted)',
          }}
        >
          <div className="space-y-0.5">
            <div className="font-semibold" style={{ color: 'var(--fg)' }}>
              Paste a YouTube Link (No Key Needed) or Add API Key for Search
            </div>
            <div>
              Paste any <code>youtube.com/watch?v=...</code> or <code>youtu.be/...</code> URL in the search bar above to play immediately, or get a free key at{' '}
              <a
                href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline"
                style={{ color: 'var(--accent)' }}
              >
                Google Cloud Console <ExternalLink className="h-3 w-3" />
              </a>
              .
            </div>
          </div>
          <button
            onClick={onOpenSettings}
            className="pixel-box flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <KeyRound className="h-3.5 w-3.5" /> Add API Key
          </button>
        </div>
      )}

      <VirtualizedTrackList tracks={mergedTracks} playlists={playlists} />
    </div>
  );
}
