import { useEffect, useRef } from 'react';
import { useThemeStore } from '../stores/useThemeStore';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  char?: string;
}

export function ParticleOverlay() {
  const theme = useThemeStore((s) => s.config.appearance.theme);
  const enabled = useThemeStore((s) => s.config.appearance.particlesEnabled);
  const reducedMotion = useThemeStore((s) => s.config.appearance.reducedMotion);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const count = 28;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.6,
      vy: 0.6 + Math.random() * 1.1,
      size: 3 + Math.random() * 3,
      char: String.fromCharCode(0x30a0 + Math.floor(Math.random() * 64)),
    }));

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const cs = getComputedStyle(document.documentElement);
      const accent = cs.getPropertyValue('--accent').trim() || '#ffb7d5';

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > canvas.height + 10) {
          p.y = -10;
          p.x = Math.random() * canvas.width;
        }
        if (p.x < -10) p.x = canvas.width + 10;
        if (p.x > canvas.width + 10) p.x = -10;

        if (theme === 'hacker-green') {
          ctx.fillStyle = 'rgba(51, 255, 102, 0.22)';
          ctx.font = '12px monospace';
          ctx.fillText(p.char || '1', p.x, p.y);
        } else if (theme === 'sakura-pixel') {
          ctx.fillStyle = 'rgba(255, 183, 213, 0.36)';
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size + 2, p.size);
        } else if (theme === 'nordic-frost') {
          ctx.fillStyle = 'rgba(236, 239, 244, 0.28)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = accent;
          ctx.globalAlpha = 0.16;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          ctx.globalAlpha = 1;
        }
      }
    }, 45);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', resize);
    };
  }, [theme, enabled, reducedMotion]);

  if (!enabled || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9980]"
    />
  );
}
