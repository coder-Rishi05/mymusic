import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic2 } from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';

interface LrcLine {
  timeSec: number;
  text: string;
}

function parseLrc(raw: string): LrcLine[] {
  const lines: LrcLine[] = [];
  for (const row of raw.split('\n')) {
    const match = /^\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\](.*)$/.exec(row.trim());
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const msPart = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0;
    const text = match[4].trim();
    if (text) {
      lines.push({ timeSec: mins * 60 + secs + msPart, text });
    }
  }
  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

export function LyricsPanel() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const seek = usePlayerStore((s) => s.seek);

  const [loading, setLoading] = useState(false);
  const [syncedRaw, setSyncedRaw] = useState<string | null>(null);
  const [plainRaw, setPlainRaw] = useState<string | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!currentTrack) {
      setSyncedRaw(null);
      setPlainRaw(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      duration: String(currentTrack.durationSec || 0),
    });

    fetch(`/api/lyrics?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { syncedLyrics?: string | null; plainLyrics?: string | null } | null) => {
        if (cancelled) return;
        setSyncedRaw(data?.syncedLyrics ?? null);
        setPlainRaw(data?.plainLyrics ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          setSyncedRaw(null);
          setPlainRaw(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist]);

  const parsedLines = useMemo(() => (syncedRaw ? parseLrc(syncedRaw) : []), [syncedRaw]);

  const activeIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < parsedLines.length; i += 1) {
      if (parsedLines[i].timeSec <= currentTime + 0.25) idx = i;
      else break;
    }
    return idx;
  }, [parsedLines, currentTime]);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIdx]);

  if (!currentTrack) {
    return (
      <div className="p-6 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
        Play a track to load synced lyrics.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-6 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
        Fetching lyrics from LRCLIB...
      </div>
    );
  }

  if (parsedLines.length > 0) {
    return (
      <div className="space-y-2 p-4">
        <div className="mb-2 flex items-center gap-1.5 text-[10px] uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
          <Mic2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          <span>Synced Lyrics (click line to seek)</span>
        </div>
        {parsedLines.map((line, idx) => {
          const isActive = idx === activeIdx;
          return (
            <button
              key={`${line.timeSec}-${idx}`}
              ref={isActive ? activeRef : undefined}
              onClick={() => seek(line.timeSec)}
              className="block w-full rounded px-2 py-1 text-left text-sm transition"
              style={{
                color: isActive ? 'var(--accent)' : 'var(--fg-muted)',
                fontWeight: isActive ? 700 : 400,
                backgroundColor: isActive ? 'var(--selection)' : 'transparent',
              }}
            >
              {line.text}
            </button>
          );
        })}
      </div>
    );
  }

  if (plainRaw) {
    return (
      <div className="whitespace-pre-wrap p-4 text-xs leading-relaxed" style={{ color: 'var(--fg)' }}>
        {plainRaw}
      </div>
    );
  }

  return (
    <div className="p-6 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
      No lyrics found for &ldquo;{currentTrack.title}&rdquo;.
    </div>
  );
}
