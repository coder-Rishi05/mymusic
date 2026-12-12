import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sqlite } from '../db/index.js';
import { configService } from '../services/configService.js';
import { localScannerService } from '../services/localScannerService.js';
import { mapTrackRow as mapTrack, type DbTrackRow } from '../utils/trackMapper.js';

const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
};

function buildFtsQuery(raw: string): string {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/["'*]/g, ''))
    .filter(Boolean);
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export async function libraryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/tracks', async (request) => {
    const query = request.query as { q?: string; source?: string; limit?: string };
    const limit = Math.min(Math.max(Number(query.limit ?? 200), 1), 1000);
    const search = query.q?.trim();
    const source = query.source?.trim();

    if (search) {
      const ftsExpr = buildFtsQuery(search);
      if (ftsExpr) {
        const sql = source
          ? `SELECT t.* FROM tracks t
             JOIN tracks_fts f ON f.track_id = t.id
             WHERE tracks_fts MATCH ? AND t.source = ?
             ORDER BY rank LIMIT ?`
          : `SELECT t.* FROM tracks t
             JOIN tracks_fts f ON f.track_id = t.id
             WHERE tracks_fts MATCH ?
             ORDER BY rank LIMIT ?`;
        const rows = (
          source
            ? sqlite.prepare(sql).all(ftsExpr, source, limit)
            : sqlite.prepare(sql).all(ftsExpr, limit)
        ) as unknown as DbTrackRow[];
        return { tracks: rows.map(mapTrack) };
      }
    }

    const sql = source
      ? `SELECT * FROM tracks WHERE source = ? ORDER BY title COLLATE NOCASE ASC LIMIT ?`
      : `SELECT * FROM tracks ORDER BY title COLLATE NOCASE ASC LIMIT ?`;
    const rows = (
      source ? sqlite.prepare(sql).all(source, limit) : sqlite.prepare(sql).all(limit)
    ) as unknown as DbTrackRow[];
    return { tracks: rows.map(mapTrack) };
  });

  app.get('/api/tracks/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const row = sqlite.prepare(`SELECT * FROM tracks WHERE id = ?`).get(id) as
      | DbTrackRow
      | undefined;
    if (!row) {
      return reply.code(404).send({ error: 'Track not found' });
    }
    return { track: mapTrack(row) };
  });

  app.post('/api/library/scan', async (request, reply) => {
    const bodySchema = z.object({
      folders: z.array(z.string()).optional(),
      addFolders: z.array(z.string()).optional(),
      useDefaultMusicFolder: z.boolean().optional(),
    });
    const parsed = bodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid scan request body' });
    }

    const extraFolders = [...(parsed.data.addFolders ?? [])];
    if (parsed.data.useDefaultMusicFolder) {
      const defaultMusicDir = path.join(os.homedir(), 'Music');
      if (fs.existsSync(defaultMusicDir)) {
        extraFolders.push(defaultMusicDir);
      }
    }

    if (extraFolders.length > 0) {
      const existing = configService.getConfig().libraryFolders;
      const merged = Array.from(
        new Set([...existing, ...extraFolders.map((f) => path.resolve(f))])
      );
      configService.updateConfig({ libraryFolders: merged });
    }

    const result = await localScannerService.scanFolders(parsed.data.folders);
    return result;
  });

  app.get('/api/covers/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const cover = localScannerService.getCoverPath(id);
    if (!cover) {
      return reply.code(404).send({ error: 'Cover not found' });
    }
    reply.header('Content-Type', cover.mimeType);
    reply.header('Cache-Control', 'public, max-age=86400');
    return reply.send(fs.createReadStream(cover.path));
  });

  // HTTP 206 Partial Content Range streaming for instant seeking on desktop & mobile
  app.get('/api/stream/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const row = sqlite
      .prepare(`SELECT id, file_path FROM tracks WHERE id = ?`)
      .get(id) as { id: string; file_path: string | null } | undefined;

    if (!row?.file_path || !fs.existsSync(row.file_path)) {
      return reply.code(404).send({ error: 'Audio file not found' });
    }

    const stat = fs.statSync(row.file_path);
    const total = stat.size;
    const ext = path.extname(row.file_path).toLowerCase();
    const contentType = MIME_BY_EXT[ext] ?? 'application/octet-stream';
    const rangeHeader = request.headers.range;

    reply.header('Accept-Ranges', 'bytes');
    reply.header('Content-Type', contentType);

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        reply.header('Content-Range', `bytes */${total}`);
        return reply.code(416).send();
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;

      if (start >= total || start > end) {
        reply.header('Content-Range', `bytes */${total}`);
        return reply.code(416).send();
      }

      const chunkSize = end - start + 1;
      reply.code(206);
      reply.header('Content-Range', `bytes ${start}-${end}/${total}`);
      reply.header('Content-Length', chunkSize);
      return reply.send(fs.createReadStream(row.file_path, { start, end }));
    }

    reply.code(200);
    reply.header('Content-Length', total);
    return reply.send(fs.createReadStream(row.file_path));
  });
}
