import { create } from 'zustand';
import {
  AppConfigSchema,
  BUILTIN_THEMES,
  DYNAMIC_THEME_META,
  ThemeSpecSchema,
  type AppConfig,
  type AppearanceConfig,
  type CompanionConfig,
  type FontFamily,
  type PixelMode,
  type ShortcutBinding,
  type ThemeColors,
  type ThemeSpec,
} from '@my-spotify/shared';
import { extractDominantColors } from '../theme/dynamicColor';

const LOCAL_STORAGE_KEY = 'myspotify.config.v1';

const DYNAMIC_THEME_SPEC: ThemeSpec = {
  ...DYNAMIC_THEME_META,
  colors: {
    ...BUILTIN_THEMES[0].colors,
  },
};

const FONT_STACK_MAP: Record<FontFamily, string> = {
  Inter: "'Inter', system-ui, sans-serif",
  'JetBrains Mono': "'JetBrains Mono', monospace",
  VT323: "'VT323', monospace",
  'Press Start 2P': "'Press Start 2P', monospace",
  Silkscreen: "'Silkscreen', monospace",
};

interface ThemeState {
  config: AppConfig;
  themes: ThemeSpec[];
  dynamicOverrides: Partial<ThemeColors>;
  configError: string | null;
  initialized: boolean;
  init: () => Promise<void>;
  setTheme: (themeId: string) => void;
  updateAppearance: (patch: Partial<AppearanceConfig>) => void;
  setFontFamily: (fontFamily: FontFamily) => void;
  setPixelMode: (pixelMode: PixelMode) => void;
  setCustomColor: (key: keyof ThemeSpec['colors'], value: string) => void;
  resetCustomOverrides: () => void;
  saveCustomTheme: (name: string) => Promise<void>;
  importCustomTheme: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  updateShortcuts: (shortcuts: ShortcutBinding[]) => void;
  updateLibraryFolders: (folders: string[]) => void;
  updateApiKeys: (apiKeys: Partial<AppConfig['apiKeys']>) => void;
  updateCompanion: (companion: Partial<CompanionConfig>) => void;
  applyDynamicCover: (coverUrl: string | null | undefined) => Promise<void>;
}

function applyAppearanceToDom(
  appearance: AppearanceConfig,
  themes: ThemeSpec[],
  dynamicOverrides: Partial<ThemeColors> = {},
): void {
  const root = document.documentElement;
  const active =
    themes.find((t) => t.id === appearance.theme) ??
    themes.find((t) => t.id === 'spotify-dark') ??
    BUILTIN_THEMES[0];

  const dynamicLayer = appearance.theme === 'dynamic' ? dynamicOverrides : {};
  const colors = { ...active.colors, ...dynamicLayer, ...appearance.customOverrides };

  root.style.setProperty('--bg', colors.bg);
  root.style.setProperty('--bg-elevated', colors.bgElevated);
  root.style.setProperty('--bg-surface', colors.bgSurface);
  root.style.setProperty('--fg', colors.fg);
  root.style.setProperty('--fg-muted', colors.fgMuted);
  root.style.setProperty('--accent', colors.accent);
  root.style.setProperty('--accent-fg', colors.accentFg);
  root.style.setProperty('--accent-2', colors.accent2);
  root.style.setProperty('--border', colors.border);
  root.style.setProperty('--selection', colors.selection);
  root.style.setProperty('--danger', colors.danger);

  root.style.setProperty('--font-main', FONT_STACK_MAP[appearance.fontFamily]);
  root.style.setProperty('--font-size', `${appearance.fontSize}px`);
  root.style.setProperty('--line-height', String(appearance.lineHeight));
  root.style.setProperty('--glass-opacity', String(appearance.opacity));
  root.style.setProperty('--glass-blur', appearance.blur ? '14px' : '0px');
  root.style.setProperty('--crt-scanline-opacity', String(appearance.crtEffect.scanlineOpacity));

  root.setAttribute('data-pixel-mode', appearance.pixelMode);
  root.setAttribute('data-theme', active.id);
}

async function persistConfigToServer(
  config: AppConfig,
  patch: Partial<AppConfig>,
): Promise<void> {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
  try {
    await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  } catch {
    // Offline fallback already saved to localStorage
  }
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  config: AppConfigSchema.parse({}),
  themes: [...BUILTIN_THEMES, DYNAMIC_THEME_SPEC],
  dynamicOverrides: {},
  configError: null,
  initialized: false,

  init: async () => {
    if (get().initialized) return;

    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) {
        const parsed = AppConfigSchema.safeParse(JSON.parse(cached));
        if (parsed.success) {
          set({ config: parsed.data });
          applyAppearanceToDom(parsed.data.appearance, get().themes, get().dynamicOverrides);
        }
      } else {
        applyAppearanceToDom(get().config.appearance, get().themes, get().dynamicOverrides);
      }
    } catch {
      applyAppearanceToDom(get().config.appearance, get().themes, get().dynamicOverrides);
    }

    try {
      const [cfgRes, themesRes] = await Promise.all([
        fetch('/api/config'),
        fetch('/api/themes'),
      ]);
      const serverThemes = themesRes.ok
        ? ((await themesRes.json()) as { themes: ThemeSpec[] }).themes
        : BUILTIN_THEMES;
      const allThemes = [...serverThemes.filter((t) => t.id !== 'dynamic'), DYNAMIC_THEME_SPEC];
      const cfgData = cfgRes.ok
        ? ((await cfgRes.json()) as { config: AppConfig }).config
        : get().config;

      set({ config: cfgData, themes: allThemes, initialized: true, configError: null });
      applyAppearanceToDom(cfgData.appearance, allThemes, get().dynamicOverrides);

      const evtSource = new EventSource('/api/config/events');
      evtSource.addEventListener('config-updated', (e) => {
        const nextConfig = AppConfigSchema.safeParse(JSON.parse((e as MessageEvent).data));
        if (nextConfig.success) {
          set({ config: nextConfig.data, configError: null });
          applyAppearanceToDom(nextConfig.data.appearance, get().themes, get().dynamicOverrides);
        }
      });
      evtSource.addEventListener('config-error', (e) => {
        const payload = JSON.parse((e as MessageEvent).data) as { error: string };
        set({ configError: payload.error });
      });
    } catch {
      set({ initialized: true });
    }
  },

  setTheme: (themeId) => {
    const nextConfig: AppConfig = {
      ...get().config,
      appearance: {
        ...get().config.appearance,
        theme: themeId,
        customOverrides: {},
      },
    };
    set({ config: nextConfig });
    applyAppearanceToDom(nextConfig.appearance, get().themes, get().dynamicOverrides);
    void persistConfigToServer(nextConfig, { appearance: nextConfig.appearance });
  },

  updateAppearance: (patch) => {
    const prev = get().config.appearance;
    const nextAppearance: AppearanceConfig = {
      ...prev,
      ...patch,
      crtEffect: {
        ...prev.crtEffect,
        ...(patch.crtEffect ?? {}),
      },
    };
    const nextConfig: AppConfig = { ...get().config, appearance: nextAppearance };
    set({ config: nextConfig });
    applyAppearanceToDom(nextAppearance, get().themes, get().dynamicOverrides);
    void persistConfigToServer(nextConfig, { appearance: nextAppearance });
  },

  setFontFamily: (fontFamily) => get().updateAppearance({ fontFamily }),
  setPixelMode: (pixelMode) => get().updateAppearance({ pixelMode }),

  setCustomColor: (key, value) => {
    const prevOverrides = get().config.appearance.customOverrides;
    get().updateAppearance({
      customOverrides: { ...prevOverrides, [key]: value },
    });
  },

  resetCustomOverrides: () => {
    get().updateAppearance({ customOverrides: {} });
  },

  saveCustomTheme: async (name) => {
    const { config, themes } = get();
    const base =
      themes.find((t) => t.id === config.appearance.theme) ?? BUILTIN_THEMES[0];
    const id = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-');
    const newTheme: ThemeSpec = {
      id: id || `custom-${Date.now()}`,
      name: name.trim() || 'Custom Theme',
      vibe: 'User custom theme',
      isDark: base.isDark,
      isBuiltIn: false,
      colors: {
        ...base.colors,
        ...config.appearance.customOverrides,
      },
    };

    try {
      const res = await fetch('/api/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTheme),
      });
      if (res.ok) {
        const { theme } = (await res.json()) as { theme: ThemeSpec };
        const updatedThemes = [...themes.filter((t) => t.id !== theme.id), theme];
        set({ themes: updatedThemes });
        get().setTheme(theme.id);
        return;
      }
    } catch {
      // Offline fallback
    }
    const updatedThemes = [...themes.filter((t) => t.id !== newTheme.id), newTheme];
    set({ themes: updatedThemes });
    get().setTheme(newTheme.id);
  },

  importCustomTheme: async (jsonText) => {
    try {
      const raw = JSON.parse(jsonText) as unknown;
      const parsed = ThemeSpecSchema.safeParse(raw);
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid theme JSON' };
      }
      const theme: ThemeSpec = { ...parsed.data, isBuiltIn: false };
      const res = await fetch('/api/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(theme),
      });
      const saved = res.ok ? ((await res.json()) as { theme: ThemeSpec }).theme : theme;
      const updatedThemes = [...get().themes.filter((t) => t.id !== saved.id), saved];
      set({ themes: updatedThemes });
      get().setTheme(saved.id);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
    }
  },

  updateShortcuts: (shortcuts) => {
    const nextConfig: AppConfig = { ...get().config, shortcuts };
    set({ config: nextConfig });
    void persistConfigToServer(nextConfig, { shortcuts });
  },

  updateLibraryFolders: (libraryFolders) => {
    const nextConfig: AppConfig = { ...get().config, libraryFolders };
    set({ config: nextConfig });
    void persistConfigToServer(nextConfig, { libraryFolders });
  },

  updateApiKeys: (partial) => {
    const nextKeys = { ...get().config.apiKeys, ...partial };
    const nextConfig: AppConfig = { ...get().config, apiKeys: nextKeys };
    set({ config: nextConfig });
    void persistConfigToServer(nextConfig, { apiKeys: nextKeys });
  },

  updateCompanion: (partial) => {
    const nextCompanion = { ...get().config.companion, ...partial };
    const nextConfig: AppConfig = { ...get().config, companion: nextCompanion };
    set({ config: nextConfig });
    void persistConfigToServer(nextConfig, { companion: nextCompanion });
  },

  applyDynamicCover: async (coverUrl) => {
    if (!coverUrl) {
      set({ dynamicOverrides: {} });
      if (get().config.appearance.theme === 'dynamic') {
        applyAppearanceToDom(get().config.appearance, get().themes, {});
      }
      return;
    }
    const extracted = await extractDominantColors(coverUrl);
    if (!extracted) return;
    set({ dynamicOverrides: extracted });
    if (get().config.appearance.theme === 'dynamic') {
      applyAppearanceToDom(get().config.appearance, get().themes, extracted);
    }
  },
}));
