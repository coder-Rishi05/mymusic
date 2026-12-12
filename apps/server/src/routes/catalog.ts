import type { FastifyInstance } from 'fastify';
import { TrackSchema } from '@my-spotify/shared';
import { sqlite } from '../db/index.js';
import {
  fetchSyncedLyrics,
  searchAudius,
  searchJamendo,
  searchYouTube,
} from '../services/catalogService.js';
import { mapTrackRow, type DbTrackRow } from '../utils/trackMapper.js';

function buildFtsQuery(raw: string): string {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/["'*]/g, ''))
    .filter(Boolean);
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/search', async (request) => {
    const query = request.query as { q?: string; source?: string };
    const q = (query.q ?? '').trim();
    const source = query.source ?? 'all';

    let local: ReturnType<typeof mapTrackRow>[] = [];
    if (source === 'all' || source === 'local') {
      if (q) {
        const fts = buildFtsQuery(q);
        if (fts) {
          const rows = sqlite
            .prepare(
              `SELECT t.* FROM tracks t
               JOIN tracks_fts f ON f.track_id = t.id
               WHERE tracks_fts MATCH ? AND t.source = 'local'
               ORDER BY rank LIMIT 30`,
            )
            .all(fts) as unknown as DbTrackRow[];
          local = rows.map(mapTrackRow);
        }
      } else {
        const rows = sqlite
          .prepare(`SELECT * FROM tracks WHERE source = 'local' ORDER BY created_at DESC LIMIT 20`)
          .all() as unknown as DbTrackRow[];
        local = rows.map(mapTrackRow);
      }
    }

    const [audius, jamendo, youtube] = await Promise.all([
      source === 'all' || source === 'audius' ? searchAudius(q, 20) : Promise.resolve([]),
      source === 'all' || source === 'jamendo'
        ? searchJamendo(q, 20)
        : Promise.resolve({ tracks: [], configured: true }),
      source === 'all' || source === 'youtube'
        ? searchYouTube(q, 15)
        : Promise.resolve({ tracks: [], configured: true }),
    ]);

    return {
      local,
      audius,
      jamendo: jamendo.tracks,
      youtube: youtube.tracks,
      configured: {
        audius: true,
        jamendo: jamendo.configured,
        youtube: youtube.configured,
      },
    };
  });

  app.post('/api/tracks/external', async (request, reply) => {
    const parsed = TrackSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid external track payload' });
    }
    const t = parsed.data;
    const now = t.createdAt ?? new Date().toISOString();

    sqlite
      .prepare(
        `INSERT INTO tracks (id, source, external_id, title, artist, album, genre, duration_sec, cover_url, file_path, stream_url, downloadable, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           artist = excluded.artist,
           album = excluded.album,
           duration_sec = excluded.duration_sec,
           cover_url = excluded.cover_url,
           stream_url = excluded.stream_url`,
      )
      .run(
        t.id,
        t.source,
        t.externalId ?? null,
        t.title,
        t.artist,
        t.album,
        t.genre ?? null,
        t.durationSec,
        t.coverUrl ?? null,
        t.streamUrl ?? null,
        t.downloadable ? 1 : 0,
        now,
      );

    sqlite.prepare(`DELETE FROM tracks_fts WHERE track_id = ?`).run(t.id);
    sqlite
      .prepare(`INSERT INTO tracks_fts (track_id, title, artist, album) VALUES (?, ?, ?, ?)`)
      .run(t.id, t.title, t.artist, t.album);

    return { saved: true, track: { ...t, createdAt: now } };
  });

  app.get('/api/lyrics', async (request, reply) => {
    const query = request.query as {
      title?: string;
      artist?: string;
      album?: string;
      duration?: string;
    };
    const title = query.title?.trim() ?? '';
    const artist = query.artist?.trim() ?? '';
    if (!title) {
      return reply.code(400).send({ error: 'title parameter is required' });
    }
    const lyrics = await fetchSyncedLyrics(
      title,
      artist,
      query.album,
      query.duration ? Number(query.duration) : undefined,
    );
    return lyrics;
  });

  app.get('/api/stats', async () => {
    const totals = sqlite
      .prepare(
        `SELECT COUNT(*) AS total_plays, COALESCE(SUM(duration_listened_sec), 0) AS total_seconds
         FROM play_history`,
      )
      .get() as { total_plays: number; total_seconds: number };

    const topTracks = sqlite
      .prepare(
        `SELECT t.*, COUNT(h.id) AS plays
         FROM play_history h
         JOIN tracks t ON t.id = h.track_id
         GROUP BY t.id
         ORDER BY plays DESC
         LIMIT 10`,
      )
      .all() as unknown as Array<DbTrackRow & { plays: number }>;

    const topArtists = sqlite
      .prepare(
        `SELECT t.artist, COUNT(h.id) AS plays
         FROM play_history h
         JOIN tracks t ON t.id = h.track_id
         GROUP BY t.artist
         ORDER BY plays DESC
         LIMIT 8`,
      )
      .all() as Array<{ artist: string; plays: number }>;

    const sourceBreakdown = sqlite
      .prepare(
        `SELECT source, COUNT(*) AS count
         FROM tracks
         GROUP BY source`,
      )
      .all() as Array<{ source: string; count: number }>;

    return {
      totalPlays: Number(totals.total_plays ?? 0),
      totalListeningSec: Number(totals.total_seconds ?? 0),
      topTracks: topTracks.map((row) => ({
        track: mapTrackRow(row),
        plays: Number(row.plays),
      })),
      topArtists: topArtists.map((a) => ({
        artist: a.artist,
        plays: Number(a.plays),
      })),
      sourceBreakdown: sourceBreakdown.map((s) => ({
        source: s.source,
        count: Number(s.count),
      })),
    };
  });
}
