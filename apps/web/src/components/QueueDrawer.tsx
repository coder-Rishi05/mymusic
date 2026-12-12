import { ListMusic, Mic2, Music2, Sliders, Trash2, X } from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { LyricsPanel } from './LyricsPanel';
import { EqualizerPanel } from './EqualizerPanel';

export type StudioTab = 'queue' | 'lyrics' | 'eq';

interface QueueDrawerProps {
  open: boolean;
  tab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  onClose: () => void;
}

export function QueueDrawer({ open, tab, onTabChange, onClose }: QueueDrawerProps) {
  const { currentTrack, queue, queueIndex, playAtQueueIndex, removeFromQueue, clearQueue } =
    usePlayerStore();

  if (!open) return null;

  const upNext = queue
    .map((track, idx) => ({ track, idx }))
    .filter(({ idx }) => idx > queueIndex);

  return (
    <aside
      className="pixel-box hidden w-80 shrink-0 flex-col rounded-xl border lg:flex"
      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
    >
      <div
        className="flex items-center justify-between border-b px-2.5 py-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex gap-1">
          {[
            { id: 'queue' as const, icon: ListMusic, label: 'Queue' },
            { id: 'lyrics' as const, icon: Mic2, label: 'Lyrics' },
            { id: 'eq' as const, icon: Sliders, label: 'EQ & FX' },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--fg-muted)',
                }}
              >
                <item.icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 hover:opacity-80"
          style={{ color: 'var(--fg-muted)' }}
          aria-label="Close studio panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === 'lyrics' && <LyricsPanel />}
        {tab === 'eq' && <EqualizerPanel />}
        {tab === 'queue' && (
          <div className="space-y-4 p-3">
            {currentTrack && (
              <section>
                <div
                  className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  Now Playing
                </div>
                <div
                  className="pixel-box flex items-center gap-2.5 rounded-lg border p-2"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent)' }}
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    {currentTrack.coverUrl ? (
                      <img
                        src={currentTrack.coverUrl}
                        alt={currentTrack.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Music2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                      {currentTrack.title}
                    </div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                      {currentTrack.artist}
                    </div>
                  </div>
                </div>
              </section>
            )}

            <section>
              <div className="mb-1.5 flex items-center justify-between">
                <span
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  Up Next ({upNext.length})
                </span>
                {upNext.length > 0 && (
                  <button
                    onClick={clearQueue}
                    className="text-[10px] hover:underline"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    Clear
                  </button>
                )}
              </div>

              {upNext.length === 0 ? (
                <p className="py-4 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
                  Queue is empty
                </p>
              ) : (
                <div className="space-y-1">
                  {upNext.map(({ track, idx }) => (
                    <div
                      key={`${track.id}-${idx}`}
                      onClick={() => void playAtQueueIndex(idx)}
                      className="group flex cursor-pointer items-center gap-2 rounded-lg p-1.5 transition hover:bg-[var(--bg-surface)]"
                    >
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
                          <Music2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium">{track.title}</div>
                        <div className="truncate text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                          {track.artist}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(idx);
                        }}
                        className="p-1 opacity-0 transition group-hover:opacity-100"
                        style={{ color: 'var(--fg-muted)' }}
                        aria-label="Remove from queue"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
