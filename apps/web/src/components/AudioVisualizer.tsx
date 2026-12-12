import { useEffect, useRef, useState } from 'react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useThemeStore } from '../stores/useThemeStore';

type VisualizerStyle = 'bars' | 'pixel' | 'wave';

export function AudioVisualizer() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const getAnalyserData = usePlayerStore((s) => s.getAnalyserData);
  const reducedMotion = useThemeStore((s) => s.config.appearance.reducedMotion);

  const [style, setStyle] = useState<VisualizerStyle>('bars');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buffer = new Uint8Array(64);
    let rafId = 0;

    const render = () => {
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);

      const cs = getComputedStyle(document.documentElement);
      const accent = cs.getPropertyValue('--accent').trim() || '#1ED760';
      const accent2 = cs.getPropertyValue('--accent-2').trim() || '#FFA42B';

      const hasLive = isPlaying && !reducedMotion && getAnalyserData(buffer);

      if (!hasLive) {
        for (let i = 0; i < 24; i += 1) {
          const val = isPlaying ? ((Math.sin(Date.now() / 220 + i * 0.6) + 1) * 0.35 + 0.15) : 0.12;
          const barH = Math.max(3, val * height);
          const x = (i / 24) * width;
          const w = width / 24 - 2;
          ctx.fillStyle = i % 2 === 0 ? accent : accent2;
          ctx.fillRect(x, height - barH, w, barH);
        }
      } else if (style === 'wave') {
        ctx.beginPath();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        const slice = width / buffer.length;
        for (let i = 0; i < buffer.length; i += 1) {
          const y = height - (buffer[i] / 255) * (height - 6) - 3;
          if (i === 0) ctx.moveTo(0, y);
          else ctx.lineTo(i * slice, y);
        }
        ctx.stroke();
      } else {
        const bars = 28;
        const barW = width / bars - 2;
        for (let i = 0; i < bars; i += 1) {
          const val = buffer[i] / 255;
          const rawH = Math.max(4, val * (height - 4));
          const x = i * (barW + 2);

          if (style === 'pixel') {
            const blocks = Math.max(1, Math.floor(rawH / 6));
            for (let b = 0; b < blocks; b += 1) {
              ctx.fillStyle = b > blocks - 3 ? accent2 : accent;
              ctx.fillRect(x, height - (b + 1) * 6, barW, 4);
            }
          } else {
            ctx.fillStyle = i % 3 === 0 ? accent2 : accent;
            ctx.fillRect(x, height - rawH, barW, rawH);
          }
        }
      }

      if (isPlaying && !reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, style, currentTrack?.id, reducedMotion, getAnalyserData]);

  return (
    <div
      className="pixel-box rounded-xl border p-3"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
          Visualizer {currentTrack?.source === 'youtube' ? '(Simulated YT)' : '(Live WebAudio)'}
        </span>
        <div className="flex gap-1">
          {(['bars', 'pixel', 'wave'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setStyle(m)}
              className="rounded px-2 py-0.5 text-[10px] capitalize"
              style={{
                backgroundColor: style === m ? 'var(--accent)' : 'var(--bg-elevated)',
                color: style === m ? 'var(--accent-fg)' : 'var(--fg-muted)',
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <canvas ref={canvasRef} width={320} height={72} className="h-18 w-full rounded" />
    </div>
  );
}
