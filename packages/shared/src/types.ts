import { z } from 'zod';

export const AudioSourceSchema = z.enum(['local', 'audius', 'archive', 'jamendo', 'youtube']);
export type AudioSource = z.infer<typeof AudioSourceSchema>;

export const TrackSchema = z.object({
  id: z.string(),
  source: AudioSourceSchema,
  externalId: z.string().nullable().optional(),
  title: z.string(),
  artist: z.string(),
  album: z.string().default('Unknown Album'),
  genre: z.string().nullable().optional(),
  durationSec: z.number().nonnegative().default(0),
  coverUrl: z.string().nullable().optional(),
  streamUrl: z.string().nullable().optional(),
  downloadable: z.boolean().default(false),
  createdAt: z.string().optional(),
});
export type Track = z.infer<typeof TrackSchema>;

export const PlaylistSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  description: z.string().default(''),
  coverUrl: z.string().nullable().optional(),
  trackCount: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Playlist = z.infer<typeof PlaylistSchema>;

export const ThemeColorsSchema = z.object({
  bg: z.string(),
  bgElevated: z.string(),
  bgSurface: z.string(),
  fg: z.string(),
  fgMuted: z.string(),
  accent: z.string(),
  accentFg: z.string(),
  accent2: z.string(),
  border: z.string(),
  selection: z.string(),
  danger: z.string().default('#ef4444'),
});
export type ThemeColors = z.infer<typeof ThemeColorsSchema>;

export const ThemeSpecSchema = z.object({
  id: z.string(),
  name: z.string(),
  vibe: z.string().default(''),
  isDark: z.boolean().default(true),
  isBuiltIn: z.boolean().default(false),
  colors: ThemeColorsSchema,
});
export type ThemeSpec = z.infer<typeof ThemeSpecSchema>;

export const FontFamilySchema = z.enum([
  'Inter',
  'JetBrains Mono',
  'VT323',
  'Press Start 2P',
  'Silkscreen',
]);
export type FontFamily = z.infer<typeof FontFamilySchema>;

export const PixelModeSchema = z.enum(['off', 'subtle', 'full']);
export type PixelMode = z.infer<typeof PixelModeSchema>;

export const CrtEffectSchema = z.object({
  enabled: z.boolean().default(false),
  scanlineOpacity: z.number().min(0).max(0.5).default(0.14),
  vignette: z.boolean().default(true),
  phosphorGlow: z.boolean().default(false),
});
export type CrtEffect = z.infer<typeof CrtEffectSchema>;

export const CompanionPositionSchema = z.enum([
  'bottom-right',
  'bottom-left',
  'top-right',
  'player-bar',
]);
export type CompanionPosition = z.infer<typeof CompanionPositionSchema>;

export const CompanionConfigSchema = z.object({
  enabled: z.boolean().default(true),
  characterId: z.string().default('bit-neko'),
  position: CompanionPositionSchema.default('bottom-right'),
  scale: z.number().int().min(1).max(4).default(2),
  opacity: z.number().min(0).max(1).default(0.92),
});
export type CompanionConfig = z.infer<typeof CompanionConfigSchema>;

export const ShortcutBindingSchema = z.object({
  id: z.string(),
  label: z.string(),
  keybinding: z.string(),
});
export type ShortcutBinding = z.infer<typeof ShortcutBindingSchema>;

export const AppearanceConfigSchema = z.object({
  theme: z.string().default('spotify-dark'),
  fontFamily: FontFamilySchema.default('Inter'),
  fontSize: z.number().min(11).max(22).default(14),
  lineHeight: z.number().min(1.0).max(1.8).default(1.35),
  pixelMode: PixelModeSchema.default('off'),
  opacity: z.number().min(0.3).max(1.0).default(0.96),
  blur: z.boolean().default(true),
  particlesEnabled: z.boolean().default(false),
  reducedMotion: z.boolean().default(false),
  crtEffect: CrtEffectSchema.default({}),
  customOverrides: z.record(z.string()).default({}),
});
export type AppearanceConfig = z.infer<typeof AppearanceConfigSchema>;

export const ApiKeysConfigSchema = z.object({
  jamendoClientId: z.string().default(''),
  youtubeApiKey: z.string().default(''),
});
export type ApiKeysConfig = z.infer<typeof ApiKeysConfigSchema>;

export const AppConfigSchema = z.object({
  version: z.number().int().default(1),
  libraryFolders: z.array(z.string()).default([]),
  apiKeys: ApiKeysConfigSchema.default({}),
  appearance: AppearanceConfigSchema.default({}),
  companion: CompanionConfigSchema.default({}),
  shortcuts: z.array(ShortcutBindingSchema).default([
    { id: 'command-palette', label: 'Command Palette', keybinding: 'Ctrl+K' },
    { id: 'instant-search', label: 'Instant Search', keybinding: 'Ctrl+P' },
    { id: 'open-settings', label: 'Settings & Theme Editor', keybinding: 'Ctrl+,' },
    { id: 'toggle-play', label: 'Play / Pause', keybinding: 'Space' },
    { id: 'toggle-lyrics', label: 'Toggle Lyrics', keybinding: 'L' },
    { id: 'toggle-queue', label: 'Toggle Queue', keybinding: 'Q' },
  ]),
});
export type AppConfig = z.infer<typeof AppConfigSchema>;
