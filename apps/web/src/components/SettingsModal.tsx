import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  Keyboard,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type { CompanionPosition, FontFamily, PixelMode, ThemeSpec } from '@my-spotify/shared';
import { useThemeStore } from '../stores/useThemeStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useOfflineStore } from '../stores/useOfflineStore';
import { useToastStore } from '../stores/useToastStore';
import { formatKeyEvent } from '../hooks/useKeyboardShortcuts';
import type { SpriteManifestClient } from './CompanionCanvas';

const FONTS: FontFamily[] = ['Inter', 'JetBrains Mono', 'VT323', 'Press Start 2P', 'Silkscreen'];
const PIXEL_MODES: PixelMode[] = ['off', 'subtle', 'full'];
const POSITIONS: CompanionPosition[] = ['bottom-right', 'bottom-left', 'top-right', 'player-bar'];

interface SettingsModalProps {
  open: boolean;
  initialTab?: 'appearance' | 'companion' | 'library' | 'shortcuts';
  onClose: () => void;
}

export function SettingsModal({ open, initialTab, onClose }: SettingsModalProps) {
  const {
    config,
    themes,
    setTheme,
    setFontFamily,
    setPixelMode,
    updateAppearance,
    setCustomColor,
    resetCustomOverrides,
    saveCustomTheme,
    importCustomTheme,
    updateShortcuts,
    updateLibraryFolders,
    updateApiKeys,
    updateCompanion,
  } = useThemeStore();
  const { scanLibrary, scanning } = useLibraryStore();
  const { offlineTracks, totalBytes, clearAllOffline } = useOfflineStore();
  const pushToast = useToastStore((s) => s.pushToast);

  const [tab, setTab] = useState<'appearance' | 'companion' | 'library' | 'shortcuts'>(
    'appearance',
  );
  const [customName, setCustomName] = useState('');
  const [importJson, setImportJson] = useState('');
  const [newFolder, setNewFolder] = useState('');
  const [recordingId, setRecordingId] = useState<string | null>(null);

  const [sprites, setSprites] = useState<SpriteManifestClient[]>([]);
  const [spriteName, setSpriteName] = useState('');
  const [spriteFw, setSpriteFw] = useState(32);
  const [spriteFh, setSpriteFh] = useState(32);
  const [spriteFrames, setSpriteFrames] = useState(6);
  const [spriteDataUrl, setSpriteDataUrl] = useState<string | null>(null);

  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialTab) setTab(initialTab);
    fetch('/api/sprites')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sprites?: SpriteManifestClient[] } | null) => {
        if (d?.sprites) setSprites(d.sprites);
      })
      .catch(() => {});

    fetch('/api/network')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { webUrls?: string[] } | null) => {
        if (d?.webUrls) setLanUrls(d.webUrls);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const { appearance, companion } = config;
  const activeTheme = themes.find((t) => t.id === appearance.theme) ?? themes[0];
  const currentColors: ThemeSpec['colors'] = {
    ...activeTheme.colors,
    ...appearance.customOverrides,
  };

  const handleExportTheme = () => {
    const payload: ThemeSpec = {
      ...activeTheme,
      isBuiltIn: false,
      colors: currentColors,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTheme.id}.theme.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Theme JSON exported', 'success');
  };

  const handleImport = async () => {
    if (!importJson.trim()) return;
    const res = await importCustomTheme(importJson);
    if (res.ok) {
      setImportJson('');
      pushToast('Custom theme imported & applied!', 'success');
    } else {
      pushToast(res.error ?? 'Import failed', 'error');
    }
  };

  const handleSpriteFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSpriteDataUrl(reader.result);
        if (!spriteName) setSpriteName(file.name.replace(/\.png$/i, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSprite = async () => {
    if (!spriteDataUrl || !spriteName.trim()) return;
    try {
      const res = await fetch('/api/sprites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: spriteName.trim(),
          frameWidth: spriteFw,
          frameHeight: spriteFh,
          fps: 10,
          imageBase64: spriteDataUrl,
          animations: {
            idle: { row: 0, frames: spriteFrames },
            playing: { row: 1, frames: spriteFrames },
            success: { row: 2, frames: spriteFrames },
            error: { row: 3, frames: spriteFrames },
          },
        }),
      });
      if (!res.ok) {
        pushToast('Failed to save custom sprite', 'error');
        return;
      }
      const { sprite } = (await res.json()) as { sprite: SpriteManifestClient };
      setSprites((prev) => [...prev.filter((s) => s.id !== sprite.id), sprite]);
      updateCompanion({ characterId: sprite.id, enabled: true });
      window.dispatchEvent(new Event('myspotify:sprites-updated'));
      setSpriteName('');
      setSpriteDataUrl(null);
      pushToast(`Sprite "${sprite.name}" imported!`, 'success');
    } catch {
      pushToast('Sprite upload failed', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pixel-box flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <Palette className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Settings &amp; Live Customization Studio</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 hover:opacity-80"
            style={{ color: 'var(--fg-muted)' }}
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="flex flex-wrap gap-1 border-b px-4 py-2"
          style={{ borderColor: 'var(--border)' }}
        >
          {[
            { id: 'appearance' as const, icon: Palette, label: 'Themes & Look' },
            { id: 'companion' as const, icon: Sparkles, label: 'Companion' },
            { id: 'library' as const, icon: FolderOpen, label: 'Library & LAN' },
            { id: 'shortcuts' as const, icon: Keyboard, label: 'Shortcuts' },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className="pixel-box flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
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

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {tab === 'appearance' && (
            <>
              <section>
                <h3
                  className="mb-2 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  1-Click Themes ({themes.length})
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {themes.map((t) => {
                    const selected = t.id === appearance.theme;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setTheme(t.id)}
                        className="pixel-box flex items-center gap-2 rounded-lg border p-2 text-left"
                        style={{
                          backgroundColor: t.colors.bgElevated,
                          borderColor: selected ? t.colors.accent : t.colors.border,
                          color: t.colors.fg,
                        }}
                      >
                        <span
                          className="h-5 w-5 shrink-0 rounded-full border"
                          style={{
                            background:
                              t.id === 'dynamic'
                                ? 'conic-gradient(#1ED760, #ff4fd8, #00e5ff, #ffb000, #1ED760)'
                                : `linear-gradient(135deg, ${t.colors.accent} 55%, ${t.colors.accent2} 55%)`,
                            borderColor: t.colors.border,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{t.name}</div>
                          <div className="truncate text-[10px]" style={{ color: t.colors.fgMuted }}>
                            {t.vibe}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    Fonts &amp; Sizing
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {FONTS.map((f) => {
                      const active = appearance.fontFamily === f;
                      return (
                        <button
                          key={f}
                          onClick={() => setFontFamily(f)}
                          className="pixel-box rounded-md border px-2.5 py-1 text-xs"
                          style={{
                            backgroundColor: active ? 'var(--selection)' : 'var(--bg-surface)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          {f}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span style={{ color: 'var(--fg-muted)' }}>
                      Font Size: {appearance.fontSize}px
                    </span>
                    <input
                      type="range"
                      min={11}
                      max={20}
                      value={appearance.fontSize}
                      onChange={(e) => updateAppearance({ fontSize: Number(e.target.value) })}
                      className="w-32 accent-[var(--accent)]"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span style={{ color: 'var(--fg-muted)' }}>
                      Line Height: {appearance.lineHeight}
                    </span>
                    <input
                      type="range"
                      min={1.0}
                      max={1.8}
                      step={0.05}
                      value={appearance.lineHeight}
                      onChange={(e) => updateAppearance({ lineHeight: Number(e.target.value) })}
                      className="w-32 accent-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    Retro, CRT &amp; Particles
                  </h3>
                  <div className="flex gap-1.5">
                    {PIXEL_MODES.map((m) => (
                      <button
                        key={m}
                        onClick={() => setPixelMode(m)}
                        className="pixel-box flex-1 rounded-md border py-1 text-xs capitalize"
                        style={{
                          backgroundColor:
                            appearance.pixelMode === m ? 'var(--accent)' : 'var(--bg-surface)',
                          color:
                            appearance.pixelMode === m ? 'var(--accent-fg)' : 'var(--fg)',
                          borderColor:
                            appearance.pixelMode === m ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <label className="flex cursor-pointer items-center justify-between text-xs">
                    <span>Frosted Glass Blur</span>
                    <input
                      type="checkbox"
                      checked={appearance.blur}
                      onChange={(e) => updateAppearance({ blur: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-xs">
                    <span>CRT Scanlines</span>
                    <input
                      type="checkbox"
                      checked={appearance.crtEffect.enabled}
                      onChange={(e) =>
                        updateAppearance({
                          crtEffect: { ...appearance.crtEffect, enabled: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-xs">
                    <span>Theme Particles (Sakura / Matrix / Snow)</span>
                    <input
                      type="checkbox"
                      checked={appearance.particlesEnabled}
                      onChange={(e) => updateAppearance({ particlesEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-xs">
                    <span>Reduced Motion</span>
                    <input
                      type="checkbox"
                      checked={appearance.reducedMotion}
                      onChange={(e) => updateAppearance({ reducedMotion: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>
                </div>
              </section>

              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    Live Color Overrides &amp; Custom Themes
                  </h3>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleExportTheme}
                      className="flex items-center gap-1 text-xs hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Download className="h-3 w-3" /> Export JSON
                    </button>
                    <button
                      onClick={resetCustomOverrides}
                      className="flex items-center gap-1 text-xs hover:underline"
                      style={{ color: 'var(--fg-muted)' }}
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ['bg', 'Background'],
                      ['bgElevated', 'Elevated'],
                      ['bgSurface', 'Surface'],
                      ['accent', 'Accent'],
                      ['accent2', 'Secondary'],
                      ['fg', 'Text'],
                      ['fgMuted', 'Muted'],
                      ['border', 'Border'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="pixel-box flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                    >
                      <span>{label}</span>
                      <input
                        type="color"
                        value={currentColors[key]}
                        onChange={(e) => setCustomColor(key, e.target.value)}
                        className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="New custom theme name..."
                    className="pixel-box flex-1 rounded-lg border px-3 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                  />
                  <button
                    onClick={() => {
                      if (!customName.trim()) return;
                      void saveCustomTheme(customName);
                      pushToast(`Theme "${customName}" saved!`, 'success');
                      setCustomName('');
                    }}
                    className="pixel-box flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Save className="h-3.5 w-3.5" /> Save Theme
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={importJson}
                    onChange={(e) => setImportJson(e.target.value)}
                    placeholder="Paste exported theme JSON to import..."
                    className="pixel-box flex-1 rounded-lg border px-3 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                  />
                  <button
                    onClick={() => void handleImport()}
                    className="pixel-box flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                  >
                    <Upload className="h-3.5 w-3.5" /> Import
                  </button>
                </div>
              </section>
            </>
          )}

          {tab === 'companion' && (
            <section className="space-y-4">
              <label className="flex cursor-pointer items-center justify-between text-xs font-semibold">
                <span>Enable Music-Reactive Pixel Companion</span>
                <input
                  type="checkbox"
                  checked={companion.enabled}
                  onChange={(e) => updateCompanion({ enabled: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>

              <div>
                <h3
                  className="mb-2 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  Choose Character ({sprites.length})
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {sprites.map((sp) => {
                    const active = companion.characterId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        onClick={() => updateCompanion({ characterId: sp.id })}
                        className="pixel-box rounded-lg border p-2.5 text-left text-xs"
                        style={{
                          backgroundColor: active ? 'var(--selection)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        <div className="font-semibold">{sp.name}</div>
                        <div className="text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                          {sp.frameWidth}×{sp.frameHeight} &bull; {sp.isBuiltIn ? 'CC0' : 'Custom'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
                    Position Preset
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {POSITIONS.map((pos) => (
                      <button
                        key={pos}
                        onClick={() => updateCompanion({ position: pos })}
                        className="pixel-box rounded border px-2 py-1 text-[11px]"
                        style={{
                          backgroundColor:
                            companion.position === pos ? 'var(--accent)' : 'var(--bg-surface)',
                          color:
                            companion.position === pos ? 'var(--accent-fg)' : 'var(--fg)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span style={{ color: 'var(--fg-muted)' }}>
                      Integer Scale: {companion.scale}×
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={4}
                      step={1}
                      value={companion.scale}
                      onChange={(e) => updateCompanion({ scale: Number(e.target.value) })}
                      className="w-32 accent-[var(--accent)]"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: 'var(--fg-muted)' }}>
                      Opacity: {Math.round(companion.opacity * 100)}%
                    </span>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={companion.opacity}
                      onChange={(e) => updateCompanion({ opacity: Number(e.target.value) })}
                      className="w-32 accent-[var(--accent)]"
                    />
                  </div>
                </div>
              </div>

              {/* Custom Sprite Sheet Importer */}
              <div
                className="pixel-box space-y-2.5 rounded-xl border p-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              >
                <div className="font-semibold">Custom Sprite Sheet Importer (&lt;30s)</div>
                <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                  Upload a PNG sprite sheet (rows: 0=idle, 1=playing, 2=success, 3=error).
                </p>
                <input
                  type="file"
                  accept="image/png"
                  onChange={handleSpriteFile}
                  className="block w-full text-xs"
                />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={spriteName}
                    onChange={(e) => setSpriteName(e.target.value)}
                    placeholder="Sprite name"
                    className="pixel-box rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
                  />
                  <input
                    type="number"
                    value={spriteFw}
                    onChange={(e) => setSpriteFw(Number(e.target.value))}
                    placeholder="Frame W"
                    className="pixel-box rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
                  />
                  <input
                    type="number"
                    value={spriteFh}
                    onChange={(e) => setSpriteFh(Number(e.target.value))}
                    placeholder="Frame H"
                    className="pixel-box rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
                  />
                  <input
                    type="number"
                    value={spriteFrames}
                    onChange={(e) => setSpriteFrames(Number(e.target.value))}
                    placeholder="Frames/row"
                    className="pixel-box rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
                  />
                </div>
                <button
                  onClick={() => void handleSaveSprite()}
                  disabled={!spriteDataUrl || !spriteName.trim()}
                  className="pixel-box rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Import &amp; Activate Sprite
                </button>
              </div>
            </section>
          )}

          {tab === 'library' && (
            <section className="space-y-3">
              {/* Mobile Wi-Fi / LAN PWA Access */}
              <div
                className="pixel-box space-y-2 rounded-lg border p-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <Wifi className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span>Mobile &amp; LAN PWA Access (Same Wi-Fi)</span>
                </div>
                <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                  Open any URL below on your phone browser and tap &ldquo;Add to Home Screen&rdquo; to install MySpotify:
                </p>
                {lanUrls.length === 0 ? (
                  <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                    No LAN IPv4 detected.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {lanUrls.map((url) => (
                      <div key={url} className="flex items-center justify-between gap-2">
                        <code className="truncate text-[11px]" style={{ color: 'var(--accent)' }}>
                          {url}
                        </code>
                        <button
                          onClick={() => {
                            void navigator.clipboard.writeText(url);
                            setCopiedUrl(url);
                            pushToast('Copied LAN URL', 'success');
                            window.setTimeout(() => setCopiedUrl(null), 1800);
                          }}
                          className="flex items-center gap-1 rounded border px-2 py-0.5 text-[10px]"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          {copiedUrl === url ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>Copy</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <h3
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  Watched Local Folders ({config.libraryFolders.length})
                </h3>
                <button
                  onClick={() => void scanLibrary()}
                  disabled={scanning}
                  className="pixel-box rounded-lg px-3 py-1.5 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {scanning ? 'Scanning...' : 'Rescan All'}
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFolder}
                  onChange={(e) => setNewFolder(e.target.value)}
                  placeholder="Add folder path (e.g. D:\Music)"
                  className="pixel-box flex-1 rounded-lg border px-3 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                />
                <button
                  onClick={() => {
                    if (!newFolder.trim()) return;
                    void scanLibrary(newFolder.trim());
                    setNewFolder('');
                  }}
                  className="pixel-box rounded-lg px-3 py-1.5 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Add &amp; Scan
                </button>
              </div>

              <div className="space-y-1.5">
                {config.libraryFolders.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    No folders added yet.
                  </p>
                ) : (
                  config.libraryFolders.map((folder) => (
                    <div
                      key={folder}
                      className="pixel-box flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                    >
                      <span className="truncate">{folder}</span>
                      <button
                        onClick={() =>
                          updateLibraryFolders(config.libraryFolders.filter((f) => f !== folder))
                        }
                        className="p-1 hover:opacity-80"
                        style={{ color: 'var(--danger)' }}
                        aria-label="Remove folder"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div
                className="pixel-box mt-4 flex items-center justify-between rounded-lg border p-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              >
                <div>
                  <div className="font-semibold">Offline IndexedDB Cache</div>
                  <div style={{ color: 'var(--fg-muted)' }}>
                    {offlineTracks.length} tracks cached ({(totalBytes / (1024 * 1024)).toFixed(2)}{' '}
                    MB)
                  </div>
                </div>
                <button
                  onClick={() => void clearAllOffline()}
                  disabled={offlineTracks.length === 0}
                  className="pixel-box rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                  style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                >
                  Clear Cache
                </button>
              </div>

              <div
                className="pixel-box mt-4 space-y-2.5 rounded-lg border p-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              >
                <div className="font-semibold">Catalog API Keys (Optional)</div>
                <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                  Audius works out of the box with zero keys. Add optional keys for Jamendo CC or
                  YouTube Data v3:
                </p>
                <input
                  type="text"
                  value={config.apiKeys.jamendoClientId}
                  onChange={(e) => updateApiKeys({ jamendoClientId: e.target.value })}
                  placeholder="Jamendo Client ID (optional)"
                  className="pixel-box w-full rounded border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
                />
                <input
                  type="password"
                  value={config.apiKeys.youtubeApiKey}
                  onChange={(e) => updateApiKeys({ youtubeApiKey: e.target.value })}
                  placeholder="YouTube Data API v3 Key (optional)"
                  className="pixel-box w-full rounded border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
                />
              </div>
            </section>
          )}

          {tab === 'shortcuts' && (
            <section className="space-y-2">
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                Click any shortcut and press your desired key combination to rebind it (saved to
                config.jsonc).
              </p>
              <div className="space-y-1.5">
                {config.shortcuts.map((shortcut) => {
                  const recording = recordingId === shortcut.id;
                  return (
                    <div
                      key={shortcut.id}
                      className="pixel-box flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                    >
                      <span className="font-medium">{shortcut.label}</span>
                      <button
                        onClick={() => setRecordingId(shortcut.id)}
                        onKeyDown={(e) => {
                          if (!recording) return;
                          e.preventDefault();
                          e.stopPropagation();
                          if (e.key === 'Escape') {
                            setRecordingId(null);
                            return;
                          }
                          const formatted = formatKeyEvent(e.nativeEvent);
                          if (!formatted) return;
                          updateShortcuts(
                            config.shortcuts.map((s) =>
                              s.id === shortcut.id ? { ...s, keybinding: formatted } : s,
                            ),
                          );
                          setRecordingId(null);
                          pushToast(`Updated shortcut: ${shortcut.label}`, 'success');
                        }}
                        className="pixel-box rounded border px-2.5 py-1 font-mono text-[11px]"
                        style={{
                          borderColor: recording ? 'var(--accent)' : 'var(--border)',
                          backgroundColor: recording ? 'var(--selection)' : 'var(--bg-elevated)',
                          color: recording ? 'var(--accent)' : 'var(--fg)',
                        }}
                      >
                        {recording ? 'Press keys...' : shortcut.keybinding}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
