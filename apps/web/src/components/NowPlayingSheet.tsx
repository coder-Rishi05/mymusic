import { useRef, useState } from 'react';
import {
  ChevronDown,
  ListMusic,
  Mic2,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
} from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { LyricsPanel } from './LyricsPanel';
import { EqualizerPanel } from './EqualizerPanel';

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface NowPlayingSheetProps {
  open: boolean;
  onClose: () => void;
}

export function NowPlayingSheet({ open, onClose }: NowPlayingSheetProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    queue,
    queueIndex,
    togglePlay,
    playNext,
    playPrev,
    seek,
    toggleShuffle,
    cycleRepeat,
    playAtQueueIndex,
  } = usePlayerStore();

  const [mode, setMode] = useState<'art' | 'queue' | 'lyrics' | 'eq'>('art');
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  if (!open || !currentTrack) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart.current || mode !== 'art') return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.current.x;
    const dy = t.clientY - touchStart.current.y;
    touchStart.current = null;

    if (dy > 85 && Math.abs(dy) > Math.abs(dx)) {
      onClose();
    } else if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) void playNext(false);
      else void playPrev();
    }
  };

  const upNext = queue
    .map((track, idx) => ({ track, idx }))
    .filter(({ idx }) => idx > queueIndex);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-50 flex flex-col justify-between p-5"
      style={{
        backgroundColor: 'var(--bg)',
        backgroundImage:
          'linear-gradient(180deg, color-mix(in srgb, var(--accent) 28%, var(--bg)) 0%, var(--bg) 65%)',
        paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex items-center justify-between">
        <button onClick={onClose} className="p-2" aria-label="Minimize player">
          <ChevronDown className="h-6 w-6" />
        </button>
        <div className="text-center">
          <div className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--fg-muted)' }}>
            Now Playing
          </div>
          <div className="max-w-44 truncate text-xs font-semibold">{currentTrack.album}</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMode((m) => (m === 'lyrics' ? 'art' : 'lyrics'))}
            className="p-1.5"
            style={{ color: mode === 'lyrics' ? 'var(--accent)' : 'var(--fg)' }}
            aria-label="Lyrics"
          >
            <Mic2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setMode((m) => (m === 'eq' ? 'art' : 'eq'))}
            className="p-1.5"
            style={{ color: mode === 'eq' ? 'var(--accent)' : 'var(--fg)' }}
            aria-label="Equalizer"
          >
            <Sliders className="h-4 w-4" />
          </button>
          <button
            onClick={() => setMode((m) => (m === 'queue' ? 'art' : 'queue'))}
            className="p-1.5"
            style={{ color: mode === 'queue' ? 'var(--accent)' : 'var(--fg)' }}
            aria-label="Queue"
          >
            <ListMusic className="h-4 w-4" />
          </button>
        </div>
      </div>

      {mode === 'lyrics' ? (
        <div className="my-3 flex-1 overflow-y-auto rounded-xl border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}>
          <LyricsPanel />
        </div>
      ) : mode === 'eq' ? (
        <div className="my-3 flex-1 overflow-y-auto rounded-xl border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}>
          <EqualizerPanel />
        </div>
      ) : mode === 'queue' ? (
        <div className="my-4 flex-1 space-y-2 overflow-y-auto">
          <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
            Up Next ({upNext.length})
          </div>
          {upNext.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
              No upcoming tracks
            </p>
          ) : (
            upNext.map(({ track, idx }) => (
              <button
                key={`${track.id}-${idx}`}
                onClick={() => void playAtQueueIndex(idx)}
                className="pixel-box flex w-full items-center gap-3 rounded-lg border p-2 text-left"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              >
                <Music2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold">{track.title}</div>
                  <div className="truncate text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                    {track.artist}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="my-auto flex flex-col items-center">
          <div
            className="pixel-box flex aspect-square w-full max-w-xs items-center justify-center overflow-hidden rounded-2xl border shadow-2xl"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            {currentTrack.coverUrl ? (
              <img
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <Music2 className="h-20 w-20" style={{ color: 'var(--accent)' }} />
            )}
          </div>
          <p className="mt-3 text-[10px]" style={{ color: 'var(--fg-muted)' }}>
            Swipe left/right to skip &bull; Swipe down to close
          </p>
        </div>
      )}

      <div className="space-y-4">
        <div>
          <h2 className="truncate text-lg font-bold">{currentTrack.title}</h2>
          <p className="truncate text-xs" style={{ color: 'var(--fg-muted)' }}>
            {currentTrack.artist}
          </p>
        </div>

        <div className="space-y-1">
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => seek(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-[var(--accent)]"
          />
          <div className="flex justify-between text-[11px]" style={{ color: 'var(--fg-muted)' }}>
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex items-center justify-around">
          <button
            onClick={toggleShuffle}
            style={{ color: shuffle ? 'var(--accent)' : 'var(--fg-muted)' }}
          >
            <Shuffle className="h-5 w-5" />
          </button>
          <button onClick={() => void playPrev()}>
            <SkipBack className="h-7 w-7" />
          </button>
          <button
            onClick={() => void togglePlay()}
            className="pixel-box flex h-14 w-14 items-center justify-center rounded-full shadow-lg"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            {isPlaying ? (
              <Pause className="h-7 w-7 fill-current" />
            ) : (
              <Play className="h-7 w-7 fill-current" />
            )}
          </button>
          <button onClick={() => void playNext(false)}>
            <SkipForward className="h-7 w-7" />
          </button>
          <button
            onClick={cycleRepeat}
            style={{ color: repeat !== 'off' ? 'var(--accent)' : 'var(--fg-muted)' }}
          >
            {repeat === 'one' ? (
              <Repeat1 className="h-5 w-5" />
            ) : (
              <Repeat className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
