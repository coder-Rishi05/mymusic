import { useEffect, useRef, useState } from 'react';
import { useThemeStore } from '../stores/useThemeStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { usePlaylistStore } from '../stores/usePlaylistStore';

export interface SpriteManifestClient {
  id: string;
  name: string;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  sheetUrl: string;
  isBuiltIn: boolean;
  animations: {
    idle: { row: number; frames: number };
    playing: { row: number; frames: number };
    success: { row: number; frames: number };
    error: { row: number; frames: number };
  };
}

const FALLBACK_SPRITE: SpriteManifestClient = {
  id: 'bit-neko',
  name: 'Bit-Neko',
  frameWidth: 32,
  frameHeight: 32,
  fps: 10,
  sheetUrl: '/sprites/bit-neko/sheet.png',
  isBuiltIn: true,
  animations: {
    idle: { row: 0, frames: 6 },
    playing: { row: 1, frames: 6 },
    success: { row: 2, frames: 8 },
    error: { row: 3, frames: 8 },
  },
};

export function CompanionCanvas() {
  const companion = useThemeStore((s) => s.config.companion);
  const reducedMotion = useThemeStore((s) => s.config.appearance.reducedMotion);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playerError = usePlayerStore((s) => s.error);
  const likedCount = usePlaylistStore((s) => s.likedIds.size);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sprites, setSprites] = useState<SpriteManifestClient[]>([FALLBACK_SPRITE]);
  const [reaction, setReaction] = useState<'none' | 'success' | 'error'>('none');
  const prevLikesRef = useRef<number | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const dragStartRef = useRef<{ mx: number; my: number; sx: number; sy: number } | null>(null);

  useEffect(() => {
    const refresh = () => {
      fetch('/api/sprites')
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { sprites?: SpriteManifestClient[] } | null) => {
          if (data?.sprites?.length) setSprites(data.sprites);
        })
        .catch(() => {});
    };
    refresh();
    window.addEventListener('myspotify:sprites-updated', refresh);
    return () => window.removeEventListener('myspotify:sprites-updated', refresh);
  }, []);

  useEffect(() => {
    if (prevLikesRef.current === null) {
      prevLikesRef.current = likedCount;
      return;
    }
    if (likedCount > prevLikesRef.current) {
      setReaction('success');
      const t = window.setTimeout(() => setReaction('none'), 2400);
      prevLikesRef.current = likedCount;
      return () => window.clearTimeout(t);
    }
    prevLikesRef.current = likedCount;
  }, [likedCount]);

  useEffect(() => {
    if (!playerError) return;
    setReaction('error');
    const t = window.setTimeout(() => setReaction('none'), 2400);
    return () => window.clearTimeout(t);
  }, [playerError]);

  const activeSprite =
    sprites.find((s) => s.id === companion.characterId) ?? sprites[0] ?? FALLBACK_SPRITE;
  const animState: keyof SpriteManifestClient['animations'] =
    reaction === 'error'
      ? 'error'
      : reaction === 'success'
        ? 'success'
        : isPlaying
          ? 'playing'
          : 'idle';

  useEffect(() => {
    if (!companion.enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.src = activeSprite.sheetUrl;

    let frame = 0;
    let timerId = 0;
    const fps = Math.max(1, Math.min(12, activeSprite.fps || 10));
    const intervalMs = Math.round(1000 / fps);

    const drawFrame = () => {
      if (!img.complete || img.naturalWidth === 0) return;
      const anim = activeSprite.animations[animState];
      const scale = Math.max(1, Math.min(4, Math.round(companion.scale)));
      const w = activeSprite.frameWidth * scale;
      const h = activeSprite.frameHeight * scale;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, h);
      const sx = (frame % anim.frames) * activeSprite.frameWidth;
      const sy = anim.row * activeSprite.frameHeight;
      ctx.drawImage(
        img,
        sx,
        sy,
        activeSprite.frameWidth,
        activeSprite.frameHeight,
        0,
        0,
        w,
        h,
      );
      if (!reducedMotion) {
        frame = (frame + 1) % anim.frames;
      }
    };

    const startLoop = () => {
      window.clearInterval(timerId);
      drawFrame();
      if (!reducedMotion && !document.hidden) {
        timerId = window.setInterval(drawFrame, intervalMs);
      }
    };

    img.onload = startLoop;
    const onVisibility = () => {
      if (document.hidden) window.clearInterval(timerId);
      else startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (img.complete) startLoop();

    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [companion.enabled, companion.scale, activeSprite, animState, reducedMotion]);

  if (!companion.enabled) return null;

  const posStyle: React.CSSProperties = dragOffset
    ? { left: dragOffset.x, top: dragOffset.y, right: 'auto', bottom: 'auto' }
    : companion.position === 'bottom-left'
      ? { left: 14, bottom: 92 }
      : companion.position === 'top-right'
        ? { right: 14, top: 68 }
        : companion.position === 'player-bar'
          ? { right: 16, bottom: 72 }
          : { right: 14, bottom: 92 };

  return (
    <div
      style={{
        ...posStyle,
        opacity: companion.opacity,
      }}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        dragStartRef.current = {
          mx: e.clientX,
          my: e.clientY,
          sx: rect.left,
          sy: rect.top,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragStartRef.current) return;
        const dx = e.clientX - dragStartRef.current.mx;
        const dy = e.clientY - dragStartRef.current.my;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          setDragOffset({
            x: Math.max(4, Math.min(window.innerWidth - 96, dragStartRef.current.sx + dx)),
            y: Math.max(4, Math.min(window.innerHeight - 96, dragStartRef.current.sy + dy)),
          });
        }
      }}
      onPointerUp={() => {
        dragStartRef.current = null;
      }}
      onClick={() => {
        setReaction('success');
        window.setTimeout(() => setReaction('none'), 1600);
      }}
      title={`${activeSprite.name} (${animState}) — drag to move, click to cheer`}
      className="fixed z-40 cursor-grab select-none active:cursor-grabbing"
    >
      <canvas
        ref={canvasRef}
        width={activeSprite.frameWidth * companion.scale}
        height={activeSprite.frameHeight * companion.scale}
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}
