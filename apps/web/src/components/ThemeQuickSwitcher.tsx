import { useState } from 'react';
import { Palette, Sparkles, Monitor, Type, RotateCcw, Save, X } from 'lucide-react';
import type { FontFamily, PixelMode, ThemeSpec } from '@my-spotify/shared';
import { useThemeStore } from '../stores/useThemeStore';

const FONTS: FontFamily[] = ['Inter', 'JetBrains Mono', 'VT323', 'Press Start 2P', 'Silkscreen'];
const PIXEL_MODES: PixelMode[] = ['off', 'subtle', 'full'];

interface ThemeQuickSwitcherProps {
  open: boolean;
  onClose: () => void;
}

export function ThemeQuickSwitcher({ open, onClose }: ThemeQuickSwitcherProps) {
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
  } = useThemeStore();

  const [customName, setCustomName] = useState('');

  if (!open) return null;

  const { appearance } = config;
  const activeTheme = themes.find((t) => t.id === appearance.theme) ?? themes[0];
  const currentColors: ThemeSpec['colors'] = {
    ...activeTheme.colors,
    ...appearance.customOverrides,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/50 p-3 sm:p-5">
      <div
        className="pixel-box theme-surface flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-xl border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <Palette className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>1-Click Theme &amp; Look Studio</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 hover:opacity-80"
            style={{ color: 'var(--fg-muted)' }}
            aria-label="Close theme studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* 1-Click Built-in & Custom Themes */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
                1-Click Themes
              </h3>
              <span className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {themes.length} available
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {themes.map((t) => {
                const isSelected = t.id === appearance.theme;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    className="pixel-box flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition"
                    style={{
                      backgroundColor: t.colors.bgElevated,
                      borderColor: isSelected ? t.colors.accent : t.colors.border,
                      color: t.colors.fg,
                    }}
                  >
                    <span
                      className="h-5 w-5 shrink-0 rounded-full border"
                      style={{
                        background: `linear-gradient(135deg, ${t.colors.accent} 55%, ${t.colors.accent2} 55%)`,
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

          {/* Typography */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
              <Type className="h-3.5 w-3.5" />
              <span>Typography</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {FONTS.map((font) => {
                const active = appearance.fontFamily === font;
                return (
                  <button
                    key={font}
                    onClick={() => setFontFamily(font)}
                    className="pixel-box rounded-lg border px-2.5 py-2 text-left text-xs transition"
                    style={{
                      backgroundColor: active ? 'var(--selection)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    {font}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3 pt-1 text-xs">
              <span style={{ color: 'var(--fg-muted)' }}>Font Size: {appearance.fontSize}px</span>
              <input
                type="range"
                min={11}
                max={20}
                value={appearance.fontSize}
                onChange={(e) => updateAppearance({ fontSize: Number(e.target.value) })}
                className="w-36 accent-[var(--accent)]"
              />
            </div>
          </section>

          {/* Pixel Mode & CRT */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
              <Monitor className="h-3.5 w-3.5" />
              <span>Retro &amp; CRT Effects</span>
            </div>
            <div className="flex gap-2">
              {PIXEL_MODES.map((mode) => {
                const active = appearance.pixelMode === mode;
                return (
                  <button
                    key={mode}
                    onClick={() => setPixelMode(mode)}
                    className="pixel-box flex-1 rounded-lg border py-1.5 text-xs font-medium capitalize"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                      color: active ? 'var(--accent-fg)' : 'var(--fg)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    Pixel: {mode}
                  </button>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-center justify-between text-xs">
              <span>CRT Scanlines &amp; Vignette</span>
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

            {appearance.crtEffect.enabled && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <span style={{ color: 'var(--fg-muted)' }}>
                  Scanlines: {Math.round(appearance.crtEffect.scanlineOpacity * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.02}
                  value={appearance.crtEffect.scanlineOpacity}
                  onChange={(e) =>
                    updateAppearance({
                      crtEffect: {
                        ...appearance.crtEffect,
                        scanlineOpacity: Number(e.target.value),
                      },
                    })
                  }
                  className="w-36 accent-[var(--accent)]"
                />
              </div>
            )}
          </section>

          {/* Live Color Tweaks */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
                <Sparkles className="h-3.5 w-3.5" />
                <span>Live Color Editor</span>
              </div>
              <button
                onClick={resetCustomOverrides}
                className="flex items-center gap-1 text-[11px] hover:underline"
                style={{ color: 'var(--fg-muted)' }}
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {(
                [
                  ['bg', 'Background'],
                  ['bgElevated', 'Surface'],
                  ['accent', 'Accent'],
                  ['fg', 'Text'],
                  ['border', 'Border'],
                  ['accent2', 'Secondary'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="pixel-box flex items-center justify-between rounded-lg border px-2 py-1.5"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                >
                  <span className="truncate text-[11px]">{label}</span>
                  <input
                    type="color"
                    value={currentColors[key]}
                    onChange={(e) => setCustomColor(key, e.target.value)}
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                placeholder="Save as custom theme..."
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="pixel-box flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--fg)',
                }}
              />
              <button
                onClick={() => {
                  if (!customName.trim()) return;
                  void saveCustomTheme(customName);
                  setCustomName('');
                }}
                className="pixel-box flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
