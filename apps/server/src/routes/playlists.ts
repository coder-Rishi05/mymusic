import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Playlist } from '@my-spotify/shared';
import { sqlite } from '../db/index.js';
import { mapTrackRow, type DbTrackRow } from '../utils/trackMapper.js';

interface DbPlaylistRow {
  id: string;
  name: string;
  description: string;
  cover_url: string | null;
  track_count: number;
  created_at: string;
  updated_at: string;
}

function mapPlaylist(row: DbPlaylistRow): Playlist {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    coverUrl: row.cover_url,
    trackCount: Number(row.track_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function playlistRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/playlists', async () => {
    const rows = sqlite
      .prepare(
        `SELECT p.*, COUNT(pt.id) AS track_count
         FROM playlists p
         LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
         GROUP BY p.id
         ORDER BY p.updated_at DESC`,
      )
      .all() as unknown as DbPlaylistRow[];
    return { playlists: rows.map(mapPlaylist) };
  });

  app.post('/api/playlists', async (request, reply) => {
    const schema = z.object({
      name: z.string().trim().min(1).max(120),
      description: z.string().max(500).optional(),
      coverUrl: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid playlist data' });
    }

    const id = `pl_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    sqlite
      .prepare(
        `INSERT INTO playlists (id, name, description, cover_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        parsed.data.name,
        parsed.data.description ?? '',
        parsed.data.coverUrl ?? null,
        now,
        now,
      );

    return reply.code(201).send({
      playlist: {
        id,
        name: parsed.data.name,
        description: parsed.data.description ?? '',
        coverUrl: parsed.data.coverUrl ?? null,
        trackCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.get('/api/playlists/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const plRow = sqlite
      .prepare(
        `SELECT p.*, COUNT(pt.id) AS track_count
         FROM playlists p
         LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
         WHERE p.id = ?
         GROUP BY p.id`,
      )
      .get(id) as DbPlaylistRow | undefined;

    if (!plRow) {
      return reply.code(404).send({ error: 'Playlist not found' });
    }

    const trackRows = sqlite
      .prepare(
        `SELECT t.* FROM playlist_tracks pt
         JOIN tracks t ON t.id = pt.track_id
         WHERE pt.playlist_id = ?
         ORDER BY pt.position ASC`,
      )
      .all(id) as unknown as DbTrackRow[];

    return {
      playlist: mapPlaylist(plRow),
      tracks: trackRows.map(mapTrackRow),
    };
  });

  app.patch('/api/playlists/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().max(500).optional(),
      coverUrl: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid playlist update' });
    }

    const existing = sqlite.prepare(`SELECT * FROM playlists WHERE id = ?`).get(id) as
      | DbPlaylistRow
      | undefined;
    if (!existing) {
      return reply.code(404).send({ error: 'Playlist not found' });
    }

    const now = new Date().toISOString();
    sqlite
      .prepare(
        `UPDATE playlists SET name = ?, description = ?, cover_url = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        parsed.data.name ?? existing.name,
        parsed.data.description ?? existing.description,
        parsed.data.coverUrl !== undefined ? parsed.data.coverUrl : existing.cover_url,
        now,
        id,
      );

    const updated = sqlite
      .prepare(
        `SELECT p.*, COUNT(pt.id) AS track_count
         FROM playlists p
         LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
         WHERE p.id = ?
         GROUP BY p.id`,
      )
      .get(id) as unknown as DbPlaylistRow;
    return { playlist: mapPlaylist(updated) };
  });

  app.delete('/api/playlists/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const result = sqlite.prepare(`DELETE FROM playlists WHERE id = ?`).run(id);
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'Playlist not found' });
    }
    return { deleted: true };
  });

  app.post('/api/playlists/:id/tracks', async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({ trackId: z.string().min(1) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'trackId required' });
    }

    const pl = sqlite.prepare(`SELECT id FROM playlists WHERE id = ?`).get(id);
    if (!pl) return reply.code(404).send({ error: 'Playlist not found' });

    const track = sqlite.prepare(`SELECT id FROM tracks WHERE id = ?`).get(parsed.data.trackId);
    if (!track) return reply.code(404).send({ error: 'Track not found' });

    const maxPosRow = sqlite
      .prepare(`SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlist_tracks WHERE playlist_id = ?`)
      .get(id) as { max_pos: number };
    const nextPos = Number(maxPosRow.max_pos) + 1;
    const now = new Date().toISOString();

    sqlite
      .prepare(
        `INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(`pt_${crypto.randomUUID().slice(0, 12)}`, id, parsed.data.trackId, nextPos, now);

    sqlite.prepare(`UPDATE playlists SET updated_at = ? WHERE id = ?`).run(now, id);
    return { added: true, position: nextPos };
  });

  app.delete('/api/playlists/:id/tracks/:trackId', async (request) => {
    const { id, trackId } = request.params as { id: string; trackId: string };
    sqlite
      .prepare(`DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?`)
      .run(id, trackId);
    sqlite
      .prepare(`UPDATE playlists SET updated_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), id);
    return { removed: true };
  });

  app.put('/api/playlists/:id/reorder', async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({ trackIds: z.array(z.string()) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'trackIds array required' });
    }

    const updateStmt = sqlite.prepare(
      `UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND track_id = ?`,
    );
    parsed.data.trackIds.forEach((trackId, index) => {
      updateStmt.run(index, id, trackId);
    });
    sqlite
      .prepare(`UPDATE playlists SET updated_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), id);
    return { reordered: true };
  });
}
