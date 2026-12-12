import { useEffect, useState } from 'react';
import { BarChart3, Clock, Disc3, Play, Trophy } from 'lucide-react';
import type { Track } from '@my-spotify/shared';
import { usePlayerStore } from '../stores/usePlayerStore';

interface StatsPayload {
  totalPlays: number;
  totalListeningSec: number;
  topTracks: Array<{ track: Track; plays: number }>;
  topArtists: Array<{ artist: string; plays: number }>;
  sourceBreakdown: Array<{ source: string; count: number }>;
}

export function StatsView() {
  const playTrack = usePlayerStore((s) => s.playTrack);
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: StatsPayload | null) => setStats(data))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-12 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
        Loading your listening stats...
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="py-12 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
        Stats unavailable offline.
      </div>
    );
  }

  const totalMins = Math.round(stats.totalListeningSec / 60);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div
          className="pixel-box rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--fg-muted)' }}>
            <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Total Plays</span>
          </div>
          <div className="mt-1 text-2xl font-bold">{stats.totalPlays}</div>
        </div>

        <div
          className="pixel-box rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--fg-muted)' }}>
            <Clock className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Listening Time</span>
          </div>
          <div className="mt-1 text-2xl font-bold">{totalMins} min</div>
        </div>

        <div
          className="pixel-box rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--fg-muted)' }}>
            <Disc3 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Catalog Sources</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
            {stats.sourceBreakdown.length === 0 ? (
              <span style={{ color: 'var(--fg-muted)' }}>No tracks yet</span>
            ) : (
              stats.sourceBreakdown.map((s) => (
                <span
                  key={s.source}
                  className="rounded px-2 py-0.5 font-semibold capitalize"
                  style={{ backgroundColor: 'var(--selection)', color: 'var(--accent)' }}
                >
                  {s.source}: {s.count}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          className="pixel-box rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
            <Trophy className="h-4 w-4" style={{ color: 'var(--accent)' }} /> Top Tracks
          </h3>
          {stats.topTracks.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
              Play a few tracks to build your Wrapped summary.
            </p>
          ) : (
            <div className="space-y-2">
              {stats.topTracks.map((item, idx) => (
                <button
                  key={item.track.id}
                  onClick={() => void playTrack(item.track)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-elevated)]"
                >
                  <span className="truncate">
                    <strong style={{ color: 'var(--accent)' }}>#{idx + 1}</strong> {item.track.title}{' '}
                    <span style={{ color: 'var(--fg-muted)' }}>— {item.track.artist}</span>
                  </span>
                  <span className="ml-2 flex shrink-0 items-center gap-1 text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                    <Play className="h-3 w-3" /> {item.plays}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section
          className="pixel-box rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
            Top Artists
          </h3>
          {stats.topArtists.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
              No artist stats recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {stats.topArtists.map((a, idx) => (
                <div
                  key={a.artist}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs"
                >
                  <span className="truncate">
                    <strong style={{ color: 'var(--accent)' }}>#{idx + 1}</strong> {a.artist}
                  </span>
                  <span style={{ color: 'var(--fg-muted)' }}>{a.plays} plays</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
