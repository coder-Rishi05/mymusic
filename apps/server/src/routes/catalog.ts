import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { TrackSchema } from '@my-spotify/shared';
import { sqlite } from '../db/index.js';
import {
  fetchSyncedLyrics,
  getAudiusHost,
  searchArchive,
  searchAudius,
  searchJamendo,
  searchYouTube,
} from '../services/catalogService.js';
import { mapTrackRow, type DbTrackRow } from '../utils/trackMapper.js';

function isPublicMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function proxyAudioResponse(
  targetUrl: string,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const headers: Record<string, string> = {};
  if (typeof request.headers.range === 'string') {
    headers.Range = request.headers.range;
  }

  const upstream = await fetch(targetUrl, {
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });

  if (!upstream.ok && upstream.status !== 206) {
    return reply.code(upstream.status).send({ error: `Upstream returned ${upstream.status}` });
  }

  reply.code(upstream.status);
  reply.header('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
  reply.header('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
  const contentLength = upstream.headers.get('content-length');
  if (contentLength) reply.header('Content-Length', contentLength);
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) reply.header('Content-Range', contentRange);

  if (!upstream.body) {
    return reply.send();
  }
  return reply.send(Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream));
}

function buildFtsQuery(raw: string): string {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/["'*]/g, ''))
    .filter(Boolean);
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/stream-external/audius/:externalId', async (request, reply) => {
    const { externalId } = request.params as { externalId: string };
    const host = await getAudiusHost();
    const targetUrl = `${host}/v1/tracks/${encodeURIComponent(externalId)}/stream?app_name=MySpotify`;
    return proxyAudioResponse(targetUrl, request, reply);
  });

  app.get('/api/proxy-stream', async (request, reply) => {
    const { url } = request.query as { url?: string };
    if (!url || !isPublicMediaUrl(url)) {
      return reply.code(400).send({ error: 'Valid public stream URL required' });
    }
    return proxyAudioResponse(url, request, reply);
  });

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

    const [audius, archive, jamendo, youtube] = await Promise.all([
      source === 'all' || source === 'audius' ? searchAudius(q, 20) : Promise.resolve([]),
      source === 'all' || source === 'archive' ? searchArchive(q, 10) : Promise.resolve([]),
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
      archive,
      jamendo: jamendo.tracks,
      youtube: youtube.tracks,
      configured: {
        audius: true,
        archive: true,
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
