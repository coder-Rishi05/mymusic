import { useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  CheckCircle2,
  Download,
  Heart,
  ListPlus,
  Music2,
  Trash2,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import type { Playlist, Track } from '@my-spotify/shared';
import { usePlayerStore } from '../stores/usePlayerStore';
import { usePlaylistStore } from '../stores/usePlaylistStore';
import { useOfflineStore } from '../stores/useOfflineStore';

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface VirtualizedTrackListProps {
  tracks: Track[];
  playlists: Playlist[];
  activePlaylistId?: string;
  onRemoveFromPlaylist?: (trackId: string) => void;
  onReorderPlaylist?: (fromIndex: number, toIndex: number) => void;
}

export function VirtualizedTrackList({
  tracks,
  playlists,
  activePlaylistId,
  onRemoveFromPlaylist,
  onReorderPlaylist,
}: VirtualizedTrackListProps) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const { currentTrack, isPlaying, playTrack, addToQueue } = usePlayerStore();
  const { likedIds, toggleLike, addTrackToPlaylist } = usePlaylistStore();
  const { cachedIds, downloadingIds, downloadTrack, removeOfflineTrack } = useOfflineStore();

  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);

  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 58,
    overscan: 8,
  });

  if (tracks.length === 0) {
    return (
      <div
        className="pixel-box rounded-xl border p-8 text-center"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <Music2 className="mx-auto mb-3 h-8 w-8" style={{ color: 'var(--accent)' }} />
        <div className="text-sm font-semibold">No tracks here yet</div>
        <p className="mt-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
          Scan a local music folder or add tracks to this view.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={parentRef}
      className="h-[54vh] min-h-[280px] overflow-y-auto pr-1"
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((vRow) => {
          const track = tracks[vRow.index];
          const isCurrent = currentTrack?.id === track.id;
          const isLiked = likedIds.has(track.id);
          const isCached = cachedIds.has(track.id);
          const isDownloading = downloadingIds.has(track.id);

          return (
            <div
              key={`${track.id}-${vRow.index}`}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: `${vRow.size}px`,
                transform: `translateY(${vRow.start}px)`,
              }}
              className="py-0.5"
            >
              <div
                onClick={() => void playTrack(track, tracks)}
                className="pixel-box group relative flex h-full cursor-pointer items-center gap-2.5 rounded-lg border border-transparent px-3 transition hover:border-[var(--border)]"
                style={{
                  backgroundColor: isCurrent ? 'var(--bg-surface)' : 'transparent',
                }}
              >
                <span
                  className="w-5 shrink-0 text-center text-xs"
                  style={{ color: isCurrent ? 'var(--accent)' : 'var(--fg-muted)' }}
                >
                  {isCurrent && isPlaying ? '▶' : vRow.index + 1}
                </span>

                <div
                  className="pixel-box flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  {track.coverUrl ? (
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <Music2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="truncate text-xs font-semibold sm:text-sm"
                      style={{ color: isCurrent ? 'var(--accent)' : 'var(--fg)' }}
                    >
                      {track.title}
                    </span>
                    {isCached && (
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent)' }}
                        aria-label="Available offline"
                      />
                    )}
                  </div>
                  <div className="truncate text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                    {track.artist} &bull; {track.album}
                  </div>
                </div>

                {/* Playlist Reorder Arrows */}
                {activePlaylistId && onReorderPlaylist && (
                  <div className="hidden items-center gap-0.5 sm:flex" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onReorderPlaylist(vRow.index, vRow.index - 1)}
                      disabled={vRow.index === 0}
                      className="p-1 opacity-60 hover:opacity-100 disabled:opacity-20"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onReorderPlaylist(vRow.index, vRow.index + 1)}
                      disabled={vRow.index === tracks.length - 1}
                      className="p-1 opacity-60 hover:opacity-100 disabled:opacity-20"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Offline Cache Toggle */}
                {track.downloadable && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isCached) void removeOfflineTrack(track.id);
                      else void downloadTrack(track);
                    }}
                    className="p-1.5 transition hover:opacity-100"
                    style={{ color: isCached ? 'var(--accent)' : 'var(--fg-muted)' }}
                    title={isCached ? 'Remove offline cache' : 'Save for offline playback'}
                    aria-label="Offline cache toggle"
                  >
                    <Download className={`h-3.5 w-3.5 ${isDownloading ? 'animate-bounce' : ''}`} />
                  </button>
                )}

                {/* Add to Playlist Menu */}
                {playlists.length > 0 && (
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() =>
                        setMenuTrackId((prev) => (prev === track.id ? null : track.id))
                      }
                      className="p-1.5 opacity-70 hover:opacity-100"
                      style={{ color: 'var(--fg-muted)' }}
                      title="Add to playlist"
                      aria-label="Add to playlist"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                    </button>
                    {menuTrackId === track.id && (
                      <div
                        className="pixel-box absolute right-0 top-7 z-30 w-44 rounded-lg border p-1 shadow-xl"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <div
                          className="px-2 py-1 text-[10px] font-semibold uppercase"
                          style={{ color: 'var(--fg-muted)' }}
                        >
                          Add to playlist
                        </div>
                        {playlists.map((pl) => (
                          <button
                            key={pl.id}
                            onClick={() => {
                              void addTrackToPlaylist(pl.id, track.id);
                              setMenuTrackId(null);
                            }}
                            className="block w-full truncate rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--selection)]"
                          >
                            {pl.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    addToQueue(track);
                  }}
                  className="hidden rounded px-2 py-1 text-[10px] opacity-0 transition group-hover:opacity-100 sm:block"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--fg-muted)',
                  }}
                >
                  + Queue
                </button>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleLike(track.id);
                  }}
                  className="p-1"
                  aria-label="Like song"
                >
                  <Heart
                    className="h-4 w-4"
                    style={{
                      color: isLiked ? 'var(--accent)' : 'var(--fg-muted)',
                      fill: isLiked ? 'var(--accent)' : 'none',
                    }}
                  />
                </button>

                {onRemoveFromPlaylist && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFromPlaylist(track.id);
                    }}
                    className="p-1 opacity-70 hover:opacity-100"
                    style={{ color: 'var(--danger)' }}
                    aria-label="Remove from playlist"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <span className="w-10 shrink-0 text-right text-xs" style={{ color: 'var(--fg-muted)' }}>
                  {formatTime(track.durationSec)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
