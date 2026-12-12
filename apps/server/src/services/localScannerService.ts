import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import { parseFile, selectCover } from 'music-metadata';
import type { Track } from '@my-spotify/shared';
import { sqlite } from '../db/index.js';
import { configService } from './configService.js';

const SUPPORTED_EXTENSIONS = new Set(['.mp3', '.flac', '.m4a', '.wav', '.ogg', '.aac', '.opus']);
const COVERS_DIR = path.resolve(process.cwd(), '../../.cache/covers');

export interface ScanResult {
  scannedFiles: number;
  addedOrUpdated: number;
  removed: number;
  folders: string[];
}

export class LocalScannerService {
  private watcher: FSWatcher | null = null;

  constructor() {
    fs.mkdirSync(COVERS_DIR, { recursive: true });
    this.setupWatchers(configService.getConfig().libraryFolders);
    configService.on('config-updated', (cfg) => {
      this.setupWatchers(cfg.libraryFolders);
    });
  }

  private setupWatchers(folders: string[]): void {
    void this.watcher?.close();
    const existing = folders.filter((f) => fs.existsSync(f));
    if (existing.length === 0) {
      this.watcher = null;
      return;
    }

    this.watcher = chokidar.watch(existing, {
      ignoreInitial: true,
      depth: 8,
      awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 100 },
    });

    this.watcher.on('add', (filePath) => {
      if (this.isSupportedAudio(filePath)) {
        void this.indexFile(filePath);
      }
    });

    this.watcher.on('unlink', (filePath) => {
      if (this.isSupportedAudio(filePath)) {
        this.removeByFilePath(filePath);
      }
    });
  }

  private isSupportedAudio(filePath: string): boolean {
    return SUPPORTED_EXTENSIONS.has(path.extname(filePath).toLowerCase());
  }

  private makeTrackId(filePath: string): string {
    const normalized = path.resolve(filePath).toLowerCase();
    return `local_${crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 16)}`;
  }

  private walkAudioFiles(dir: string, out: string[] = []): string[] {
    if (!fs.existsSync(dir)) return out;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return out;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        this.walkAudioFiles(fullPath, out);
      } else if (entry.isFile() && this.isSupportedAudio(fullPath)) {
        out.push(fullPath);
      }
    }
    return out;
  }

  async indexFile(filePath: string): Promise<Track | null> {
    const absPath = path.resolve(filePath);
    if (!fs.existsSync(absPath)) return null;

    const id = this.makeTrackId(absPath);
    const fallbackTitle = path.basename(absPath, path.extname(absPath));
    let title = fallbackTitle;
    let artist = 'Unknown Artist';
    let album = 'Unknown Album';
    let genre: string | null = null;
    let durationSec = 0;
    let coverUrl: string | null = null;

    try {
      const metadata = await parseFile(absPath, { duration: true });
      title = metadata.common.title?.trim() || fallbackTitle;
      artist = metadata.common.artist?.trim() || metadata.common.albumartist?.trim() || 'Unknown Artist';
      album = metadata.common.album?.trim() || 'Unknown Album';
      genre = metadata.common.genre?.[0]?.trim() || null;
      durationSec = Number((metadata.format.duration ?? 0).toFixed(2));

      const cover = selectCover(metadata.common.picture);
      if (cover) {
        const ext = cover.format.includes('png') ? 'png' : 'jpg';
        const coverFile = path.join(COVERS_DIR, `${id}.${ext}`);
        fs.writeFileSync(coverFile, cover.data);
        coverUrl = `/api/covers/${id}`;
      }
    } catch {
      // Fall back to filename metadata if tags are malformed
    }

    const now = new Date().toISOString();
    const streamUrl = `/api/stream/${id}`;

    sqlite
      .prepare(
        `INSERT INTO tracks (id, source, external_id, title, artist, album, genre, duration_sec, cover_url, file_path, stream_url, downloadable, created_at)
         VALUES (?, 'local', NULL, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           artist = excluded.artist,
           album = excluded.album,
           genre = excluded.genre,
           duration_sec = excluded.duration_sec,
           cover_url = COALESCE(excluded.cover_url, tracks.cover_url),
           file_path = excluded.file_path,
           stream_url = excluded.stream_url`
      )
      .run(id, title, artist, album, genre, durationSec, coverUrl, absPath, streamUrl, now);

    sqlite.prepare(`DELETE FROM tracks_fts WHERE track_id = ?`).run(id);
    sqlite
      .prepare(`INSERT INTO tracks_fts (track_id, title, artist, album) VALUES (?, ?, ?, ?)`)
      .run(id, title, artist, album);

    return {
      id,
      source: 'local',
      title,
      artist,
      album,
      genre,
      durationSec,
      coverUrl,
      streamUrl,
      downloadable: true,
      createdAt: now,
    };
  }

  private removeByFilePath(filePath: string): void {
    const id = this.makeTrackId(filePath);
    sqlite.prepare(`DELETE FROM tracks WHERE id = ?`).run(id);
    sqlite.prepare(`DELETE FROM tracks_fts WHERE track_id = ?`).run(id);
  }

  async scanFolders(folders?: string[]): Promise<ScanResult> {
    const targetFolders = (folders && folders.length > 0
      ? folders
      : configService.getConfig().libraryFolders
    ).map((f) => path.resolve(f));

    const discoveredFiles: string[] = [];
    for (const folder of targetFolders) {
      this.walkAudioFiles(folder, discoveredFiles);
    }

    let addedOrUpdated = 0;
    const activeIds = new Set<string>();
    for (const file of discoveredFiles) {
      const track = await this.indexFile(file);
      if (track) {
        activeIds.add(track.id);
        addedOrUpdated += 1;
      }
    }

    let removed = 0;
    if (!folders || folders.length === 0) {
      const existingLocal = sqlite
        .prepare(`SELECT id, file_path FROM tracks WHERE source = 'local'`)
        .all() as Array<{ id: string; file_path: string | null }>;
      for (const row of existingLocal) {
        if (!activeIds.has(row.id) || (row.file_path && !fs.existsSync(row.file_path))) {
          sqlite.prepare(`DELETE FROM tracks WHERE id = ?`).run(row.id);
          sqlite.prepare(`DELETE FROM tracks_fts WHERE track_id = ?`).run(row.id);
          removed += 1;
        }
      }
    }

    return {
      scannedFiles: discoveredFiles.length,
      addedOrUpdated,
      removed,
      folders: targetFolders,
    };
  }

  getCoverPath(trackId: string): { path: string; mimeType: string } | null {
    const safeId = path.basename(trackId);
    for (const [ext, mimeType] of [
      ['jpg', 'image/jpeg'],
      ['png', 'image/png'],
    ] as const) {
      const candidate = path.join(COVERS_DIR, `${safeId}.${ext}`);
      if (fs.existsSync(candidate)) {
        return { path: candidate, mimeType };
      }
    }
    return null;
  }

  close(): void {
    void this.watcher?.close();
  }
}

export const localScannerService = new LocalScannerService();
