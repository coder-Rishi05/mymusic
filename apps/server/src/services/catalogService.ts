import type { Track } from '@my-spotify/shared';
import { configService } from './configService.js';

let cachedAudiusHost: string | null = null;
let cachedAudiusHostAt = 0;

export async function getAudiusHost(): Promise<string> {
  if (cachedAudiusHost && Date.now() - cachedAudiusHostAt < 10 * 60_000) {
    return cachedAudiusHost;
  }
  try {
    const res = await fetch('https://api.audius.co');
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      if (json.data && json.data.length > 0) {
        cachedAudiusHost = json.data[0];
        cachedAudiusHostAt = Date.now();
        return cachedAudiusHost;
      }
    }
  } catch {
    // Fallback to well-known Audius discovery provider
  }
  return 'https://discoveryprovider.audius.co';
}

interface AudiusTrack {
  id: string;
  title: string;
  duration: number;
  genre?: string;
  user?: { name?: string };
  artwork?: { '480x480'?: string; '150x150'?: string };
}

export async function searchAudius(query: string, limit = 20): Promise<Track[]> {
  try {
    const host = await getAudiusHost();
    const endpoint = query.trim()
      ? `${host}/v1/tracks/search?query=${encodeURIComponent(query.trim())}&app_name=MySpotify&limit=${limit}`
      : `${host}/v1/tracks/trending?app_name=MySpotify&limit=${limit}`;

    const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: AudiusTrack[] };

    return (json.data ?? []).map((item) => ({
      id: `audius_${item.id}`,
      source: 'audius' as const,
      externalId: item.id,
      title: item.title || 'Untitled',
      artist: item.user?.name || 'Audius Artist',
      album: 'Audius Open Catalog',
      genre: item.genre ?? null,
      durationSec: Number(item.duration ?? 0),
      coverUrl: item.artwork?.['480x480'] || item.artwork?.['150x150'] || null,
      streamUrl: `/api/stream-external/audius/${encodeURIComponent(item.id)}`,
      downloadable: true,
    }));
  } catch {
    return [];
  }
}

interface JamendoTrack {
  id: string;
  name: string;
  duration: number;
  artist_name: string;
  album_name?: string;
  album_image?: string;
  image?: string;
  audio?: string;
  audiodownload_allowed?: boolean;
}

export async function searchJamendo(
  query: string,
  limit = 20,
): Promise<{ tracks: Track[]; configured: boolean }> {
  const clientId =
    process.env.JAMENDO_CLIENT_ID || configService.getConfig().apiKeys.jamendoClientId;
  if (!clientId) {
    return { tracks: [], configured: false };
  }

  try {
    const params = new URLSearchParams({
      client_id: clientId,
      format: 'json',
      limit: String(limit),
      audioformat: 'mp32',
    });
    if (query.trim()) params.set('search', query.trim());
    else params.set('order', 'popularity_week');

    const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { tracks: [], configured: true };
    const json = (await res.json()) as { results?: JamendoTrack[] };

    const tracks: Track[] = (json.results ?? []).map((item) => ({
      id: `jamendo_${item.id}`,
      source: 'jamendo',
      externalId: item.id,
      title: item.name,
      artist: item.artist_name || 'Jamendo Artist',
      album: item.album_name || 'Jamendo CC',
      genre: 'Creative Commons',
      durationSec: Number(item.duration ?? 0),
      coverUrl: item.album_image || item.image || null,
      streamUrl: item.audio ? `/api/proxy-stream?url=${encodeURIComponent(item.audio)}` : null,
      downloadable: Boolean(item.audiodownload_allowed ?? true),
    }));
    return { tracks, configured: true };
  } catch {
    return { tracks: [], configured: true };
  }
}

interface ArchiveDoc {
  identifier: string;
  title?: string;
  creator?: string | string[];
}

interface ArchiveFile {
  name?: string;
  format?: string;
  length?: string;
}

function parseDurationStr(raw?: string): number {
  if (!raw) return 0;
  if (/^\d+(\.\d+)?$/.test(raw)) return Math.round(Number(raw));
  const parts = raw.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export async function searchArchive(query: string, limit = 10): Promise<Track[]> {
  try {
    const qExpr = query.trim()
      ? `mediatype:audio AND (${query.trim().replace(/[^\w\s-]/g, ' ')})`
      : 'mediatype:audio AND (music OR lofi OR instrumental)';
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      qExpr,
    )}&fl[]=identifier,title,creator&sort[]=downloads+desc&rows=${limit}&output=json`;

    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const json = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = json.response?.docs ?? [];

    const resolved = await Promise.all(
      docs.slice(0, 8).map(async (doc): Promise<Track | null> => {
        try {
          const metaRes = await fetch(
            `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
            { signal: AbortSignal.timeout(5000) },
          );
          if (!metaRes.ok) return null;
          const metaJson = (await metaRes.json()) as { result?: ArchiveFile[] };
          const files = metaJson.result ?? [];
          const mp3 =
            files.find((f) => f.name && f.name.toLowerCase().endsWith('.mp3')) ??
            files.find((f) => f.name && f.name.toLowerCase().endsWith('.ogg'));
          if (!mp3?.name) return null;

          const directAudio = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(mp3.name).replace(/%2F/g, '/')}`;
          const artist = Array.isArray(doc.creator)
            ? doc.creator.join(', ')
            : doc.creator || 'Internet Archive';

          return {
            id: `archive_${doc.identifier}`,
            source: 'archive',
            externalId: doc.identifier,
            title: doc.title || doc.identifier,
            artist,
            album: 'Internet Archive Audio',
            genre: 'Open Audio',
            durationSec: parseDurationStr(mp3.length),
            coverUrl: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
            streamUrl: `/api/proxy-stream?url=${encodeURIComponent(directAudio)}`,
            downloadable: true,
          };
        } catch {
          return null;
        }
      }),
    );

    return resolved.filter((t): t is Track => Boolean(t));
  } catch {
    return [];
  }
}

function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace(/^\/+/, '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const shortsMatch = /\/shorts\/([a-zA-Z0-9_-]{11})/.exec(url.pathname);
      if (shortsMatch) return shortsMatch[1];
    }
  } catch {
    // Not a URL
  }
  return null;
}

export async function resolveYouTubeByUrl(query: string): Promise<Track | null> {
  const videoId = extractYouTubeVideoId(query);
  if (!videoId) return null;
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    return {
      id: `youtube_${videoId}`,
      source: 'youtube',
      externalId: videoId,
      title: data.title || `YouTube Video (${videoId})`,
      artist: data.author_name || 'YouTube',
      album: 'YouTube Catalog',
      genre: null,
      durationSec: 0,
      coverUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      streamUrl: null,
      downloadable: false,
    };
  } catch {
    return null;
  }
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
  };
}

export async function searchYouTube(
  query: string,
  limit = 15,
): Promise<{ tracks: Track[]; configured: boolean }> {
  // Always support direct YouTube URL / Video ID paste via official oEmbed (no API key needed)
  const oembedTrack = await resolveYouTubeByUrl(query);
  const apiKey =
    process.env.YOUTUBE_API_KEY || configService.getConfig().apiKeys.youtubeApiKey;
  if (oembedTrack) {
    return { tracks: [oembedTrack], configured: Boolean(apiKey) };
  }

  if (!apiKey) {
    return { tracks: [], configured: false };
  }
  if (!query.trim()) {
    return { tracks: [], configured: true };
  }

  try {
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10', // Music category
      maxResults: String(limit),
      q: query.trim(),
      key: apiKey,
    });
    const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { tracks: [], configured: true };
    const json = (await res.json()) as { items?: YouTubeSearchItem[] };

    const tracks: Track[] = (json.items ?? [])
      .filter((item) => Boolean(item.id?.videoId))
      .map((item) => {
        const videoId = item.id!.videoId!;
        return {
          id: `youtube_${videoId}`,
          source: 'youtube',
          externalId: videoId,
          title: item.snippet?.title || 'YouTube Track',
          artist: item.snippet?.channelTitle || 'YouTube',
          album: 'YouTube Catalog',
          genre: null,
          durationSec: 0,
          coverUrl:
            item.snippet?.thumbnails?.high?.url ||
            item.snippet?.thumbnails?.medium?.url ||
            null,
          streamUrl: null,
          downloadable: false,
        };
      });

    return { tracks, configured: true };
  } catch {
    return { tracks: [], configured: true };
  }
}

export interface LyricsResponse {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  source: string;
}

interface LrcLibRecord {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

export async function fetchSyncedLyrics(
  title: string,
  artist: string,
  album?: string,
  duration?: number,
): Promise<LyricsResponse> {
  try {
    const params = new URLSearchParams({
      track_name: title,
      artist_name: artist,
    });
    if (album && album !== 'Unknown Album') params.set('album_name', album);
    if (duration && duration > 0) params.set('duration', String(Math.round(duration)));

    const exactRes = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': 'MySpotify/0.1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (exactRes.ok) {
      const data = (await exactRes.json()) as LrcLibRecord;
      if (data.syncedLyrics || data.plainLyrics) {
        return {
          syncedLyrics: data.syncedLyrics ?? null,
          plainLyrics: data.plainLyrics ?? null,
          source: 'lrclib',
        };
      }
    }

    const searchParams = new URLSearchParams({ q: `${artist} ${title}`.trim() });
    const searchRes = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, {
      headers: { 'User-Agent': 'MySpotify/0.1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (searchRes.ok) {
      const list = (await searchRes.json()) as LrcLibRecord[];
      const match = list.find((r) => r.syncedLyrics) ?? list[0];
      if (match) {
        return {
          syncedLyrics: match.syncedLyrics ?? null,
          plainLyrics: match.plainLyrics ?? null,
          source: 'lrclib',
        };
      }
    }
  } catch {
    // Fallback to lyrics.ovh when lrclib is unreachable
  }

  try {
    const ovhRes = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist || 'Unknown')}/${encodeURIComponent(title)}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (ovhRes.ok) {
      const ovh = (await ovhRes.json()) as { lyrics?: string };
      if (ovh.lyrics?.trim()) {
        return {
          syncedLyrics: null,
          plainLyrics: ovh.lyrics.trim(),
          source: 'lyrics.ovh',
        };
      }
    }
  } catch {
    // Graceful fallback when offline
  }

  return { syncedLyrics: null, plainLyrics: null, source: 'none' };
}
