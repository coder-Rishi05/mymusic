import type { Track } from '@my-spotify/shared';

export interface DbTrackRow {
  id: string;
  source: Track['source'];
  external_id: string | null;
  title: string;
  artist: string;
  album: string;
  genre: string | null;
  duration_sec: number;
  cover_url: string | null;
  file_path: string | null;
  stream_url: string | null;
  downloadable: number;
  created_at: string;
}

export function mapTrackRow(row: DbTrackRow): Track {
  return {
    id: row.id,
    source: row.source,
    externalId: row.external_id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    genre: row.genre,
    durationSec: row.duration_sec,
    coverUrl: row.cover_url,
    streamUrl: row.stream_url,
    downloadable: Boolean(row.downloadable),
    createdAt: row.created_at,
  };
}
