import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sqlite } from '../db/index.js';
import { mapTrackRow, type DbTrackRow } from '../utils/trackMapper.js';

export async function likesAndHistoryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/likes', async () => {
    const rows = sqlite
      .prepare(
        `SELECT t.* FROM liked_tracks lt
         JOIN tracks t ON t.id = lt.track_id
         ORDER BY lt.liked_at DESC`,
      )
      .all() as unknown as DbTrackRow[];
    return { tracks: rows.map(mapTrackRow) };
  });

  app.post('/api/likes/:trackId', async (request, reply) => {
    const { trackId } = request.params as { trackId: string };
    const exists = sqlite.prepare(`SELECT id FROM tracks WHERE id = ?`).get(trackId);
    if (!exists) return reply.code(404).send({ error: 'Track not found' });

    sqlite
      .prepare(
        `INSERT INTO liked_tracks (track_id, liked_at) VALUES (?, ?)
         ON CONFLICT(track_id) DO NOTHING`,
      )
      .run(trackId, new Date().toISOString());
    return { liked: true };
  });

  app.delete('/api/likes/:trackId', async (request) => {
    const { trackId } = request.params as { trackId: string };
    sqlite.prepare(`DELETE FROM liked_tracks WHERE track_id = ?`).run(trackId);
    return { liked: false };
  });

  app.post('/api/history', async (request, reply) => {
    const schema = z.object({
      trackId: z.string().min(1),
      durationListenedSec: z.number().nonnegative().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid history payload' });
    }

    const exists = sqlite.prepare(`SELECT id FROM tracks WHERE id = ?`).get(parsed.data.trackId);
    if (!exists) return reply.code(404).send({ error: 'Track not found' });

    sqlite
      .prepare(
        `INSERT INTO play_history (id, track_id, played_at, duration_listened_sec)
         VALUES (?, ?, ?, ?)`,
      )
      .run(
        `hist_${crypto.randomUUID().slice(0, 12)}`,
        parsed.data.trackId,
        new Date().toISOString(),
        parsed.data.durationListenedSec ?? 0,
      );
    return { recorded: true };
  });

  app.get('/api/home', async () => {
    const recentlyPlayedRows = sqlite
      .prepare(
        `SELECT t.* FROM tracks t
         JOIN (
           SELECT track_id, MAX(played_at) AS last_played
           FROM play_history
           GROUP BY track_id
         ) h ON h.track_id = t.id
         ORDER BY h.last_played DESC
         LIMIT 12`,
      )
      .all() as unknown as DbTrackRow[];

    const mostPlayedRows = sqlite
      .prepare(
        `SELECT t.* FROM tracks t
         JOIN (
           SELECT track_id, COUNT(*) AS plays
           FROM play_history
           GROUP BY track_id
         ) h ON h.track_id = t.id
         ORDER BY h.plays DESC
         LIMIT 12`,
      )
      .all() as unknown as DbTrackRow[];

    const recentAdditionsRows = sqlite
      .prepare(`SELECT * FROM tracks ORDER BY created_at DESC LIMIT 12`)
      .all() as unknown as DbTrackRow[];

    return {
      recentlyPlayed: recentlyPlayedRows.map(mapTrackRow),
      mostPlayed: mostPlayedRows.map(mapTrackRow),
      newAdditions: recentAdditionsRows.map(mapTrackRow),
    };
  });
}
