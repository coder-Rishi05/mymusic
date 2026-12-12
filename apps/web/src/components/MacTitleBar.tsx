import { Maximize2, Minimize2, PictureInPicture2 } from 'lucide-react';

interface MacTitleBarProps {
  isMiniPlayer: boolean;
  isMaximized: boolean;
}

export function MacTitleBar({ isMiniPlayer, isMaximized }: MacTitleBarProps) {
  const bridge = window.myspotifyDesktop;
  if (!bridge?.isElectron) return null;

  return (
    <div
      onDoubleClick={() => {
        if (!isMiniPlayer) void bridge.maximize();
      }}
      style={{
        WebkitAppRegion: 'drag',
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border)',
      } as React.CSSProperties}
      className="flex h-8 shrink-0 select-none items-center justify-between border-b px-3"
    >
      {/* Traffic lights (Red, Yellow, Green) */}
      <div
        className="group flex items-center gap-2"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <button
          onClick={() => void bridge.close()}
          className="flex h-3 w-3 items-center justify-center rounded-full text-[9px] font-bold text-black/80"
          style={{ backgroundColor: '#ff5f57' }}
          title="Close"
          aria-label="Close window"
        >
          <span className="opacity-0 transition group-hover:opacity-100">&times;</span>
        </button>
        <button
          onClick={() => void bridge.minimize()}
          className="flex h-3 w-3 items-center justify-center rounded-full text-[9px] font-bold text-black/80"
          style={{ backgroundColor: '#febc2e' }}
          title="Minimize"
          aria-label="Minimize window"
        >
          <span className="opacity-0 transition group-hover:opacity-100">&minus;</span>
        </button>
        <button
          onClick={() => void bridge.maximize()}
          disabled={isMiniPlayer}
          className="flex h-3 w-3 items-center justify-center rounded-full text-[9px] font-bold text-black/80 disabled:opacity-40"
          style={{ backgroundColor: '#28c840' }}
          title={isMaximized ? 'Restore' : 'Maximize'}
          aria-label="Maximize window"
        >
          <span className="opacity-0 transition group-hover:opacity-100">+</span>
        </button>
      </div>

      <span className="text-[11px] font-semibold tracking-wide" style={{ color: 'var(--fg-muted)' }}>
        {isMiniPlayer ? 'MySpotify Mini' : 'MySpotify'}
      </span>

      <button
        onClick={() => void bridge.toggleMiniPlayer()}
        style={{ WebkitAppRegion: 'no-drag', color: isMiniPlayer ? 'var(--accent)' : 'var(--fg-muted)' } as React.CSSProperties}
        className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] hover:opacity-100"
        title={isMiniPlayer ? 'Expand full window' : 'Always-on-top Mini-Player'}
        aria-label="Toggle mini player"
      >
        {isMiniPlayer ? (
          <Maximize2 className="h-3.5 w-3.5" />
        ) : (
          <>
            <PictureInPicture2 className="h-3.5 w-3.5" />
            <Minimize2 className="hidden h-3 w-3 sm:inline" />
          </>
        )}
      </button>
    </div>
  );
}
