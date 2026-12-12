import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import chokidar, { type FSWatcher } from 'chokidar';
import { parse as parseJsonc, type ParseError } from 'jsonc-parser';
import {
  AppConfigSchema,
  BUILTIN_THEMES,
  ThemeSpecSchema,
  type AppConfig,
  type ThemeSpec,
} from '@my-spotify/shared';

const ROOT_CONFIG_DIR = path.resolve(process.cwd(), '../../config');
const CONFIG_FILE_PATH = path.join(ROOT_CONFIG_DIR, 'config.jsonc');
const THEMES_DIR = path.join(ROOT_CONFIG_DIR, 'themes');
const SPRITES_DIR = path.join(ROOT_CONFIG_DIR, 'sprites');

const DEFAULT_CONFIG_COMMENTS = `// MySpotify Configuration (JSONC — comments are supported!)
// Edit this file directly for <300ms live hot-reload, or use Settings (Ctrl+,).
`;

export class ConfigService extends EventEmitter {
  private currentConfig: AppConfig;
  private watcher: FSWatcher | null = null;
  private suppressWatchUntil = 0;

  constructor() {
    super();
    fs.mkdirSync(ROOT_CONFIG_DIR, { recursive: true });
    fs.mkdirSync(THEMES_DIR, { recursive: true });
    fs.mkdirSync(SPRITES_DIR, { recursive: true });

    this.currentConfig = AppConfigSchema.parse({});
    this.loadOrCreateConfig();
    this.startWatcher();
  }

  private loadOrCreateConfig(): void {
    if (!fs.existsSync(CONFIG_FILE_PATH)) {
      this.writeAtomic(this.currentConfig);
      return;
    }

    const result = this.readAndValidate();
    if (result.ok) {
      this.currentConfig = result.config;
    } else {
      console.warn('[ConfigService] Keeping last valid config:', result.error);
    }
  }

  private readAndValidate(): { ok: true; config: AppConfig } | { ok: false; error: string } {
    try {
      const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf-8');
      const errors: ParseError[] = [];
      const parsed = parseJsonc(raw, errors, { allowTrailingComma: true });
      if (errors.length > 0) {
        return { ok: false, error: `JSONC parse error at offset ${errors[0].offset}` };
      }
      const validated = AppConfigSchema.safeParse(parsed);
      if (!validated.success) {
        return { ok: false, error: validated.error.issues[0]?.message ?? 'Invalid config schema' };
      }
      return { ok: true, config: validated.data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to read config' };
    }
  }

  private writeAtomic(config: AppConfig): void {
    const tmpPath = `${CONFIG_FILE_PATH}.tmp.${Date.now()}`;
    const serialized = `${DEFAULT_CONFIG_COMMENTS}${JSON.stringify(config, null, 2)}\n`;
    this.suppressWatchUntil = Date.now() + 500;
    fs.writeFileSync(tmpPath, serialized, 'utf-8');
    fs.renameSync(tmpPath, CONFIG_FILE_PATH);
  }

  private startWatcher(): void {
    this.watcher = chokidar.watch(CONFIG_FILE_PATH, {
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 120, pollInterval: 40 },
    });

    this.watcher.on('change', () => {
      if (Date.now() < this.suppressWatchUntil) return;
      const result = this.readAndValidate();
      if (result.ok) {
        this.currentConfig = result.config;
        this.emit('config-updated', this.currentConfig);
      } else {
        this.emit('config-error', result.error);
      }
    });
  }

  getConfig(): AppConfig {
    return this.currentConfig;
  }

  updateConfig(partial: Partial<AppConfig>): AppConfig {
    const merged = AppConfigSchema.parse({
      ...this.currentConfig,
      ...partial,
      apiKeys: {
        ...this.currentConfig.apiKeys,
        ...(partial.apiKeys ?? {}),
      },
      appearance: {
        ...this.currentConfig.appearance,
        ...(partial.appearance ?? {}),
        crtEffect: {
          ...this.currentConfig.appearance.crtEffect,
          ...(partial.appearance?.crtEffect ?? {}),
        },
      },
      companion: {
        ...this.currentConfig.companion,
        ...(partial.companion ?? {}),
      },
    });
    this.currentConfig = merged;
    this.writeAtomic(merged);
    return merged;
  }

  listThemes(): ThemeSpec[] {
    const customThemes: ThemeSpec[] = [];
    try {
      const files = fs.readdirSync(THEMES_DIR).filter((f) => f.endsWith('.json'));
      for (const file of files) {
        const raw = fs.readFileSync(path.join(THEMES_DIR, file), 'utf-8');
        const parsed = ThemeSpecSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          customThemes.push({ ...parsed.data, isBuiltIn: false });
        }
      }
    } catch {
      // Ignore unreadable custom theme directory
    }
    return [...BUILTIN_THEMES, ...customThemes];
  }

  saveCustomTheme(theme: ThemeSpec): ThemeSpec {
    const validated = ThemeSpecSchema.parse({ ...theme, isBuiltIn: false });
    const safeId = validated.id.replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
    const out: ThemeSpec = { ...validated, id: safeId };
    const targetPath = path.join(THEMES_DIR, `${safeId}.json`);
    const tmpPath = `${targetPath}.tmp.${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(out, null, 2), 'utf-8');
    fs.renameSync(tmpPath, targetPath);
    return out;
  }

  close(): void {
    void this.watcher?.close();
  }
}

export const configService = new ConfigService();
