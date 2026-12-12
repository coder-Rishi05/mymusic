import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Track } from '@my-spotify/shared';

interface OfflineRecord {
  id: string;
  track: Track;
  audioBlob: Blob;
  coverBlob?: Blob;
  sizeBytes: number;
  cachedAt: string;
}

interface MySpotifyOfflineDB extends DBSchema {
  tracks: {
    key: string;
    value: OfflineRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<MySpotifyOfflineDB>> | null = null;

function getDb(): Promise<IDBPDatabase<MySpotifyOfflineDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MySpotifyOfflineDB>('myspotify-offline', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveTrackOffline(track: Track): Promise<number> {
  if (!track.downloadable) {
    throw new Error('Only local or Creative Commons tracks can be cached offline');
  }

  const audioSrc = track.streamUrl || `/api/stream/${track.id}`;
  const audioRes = await fetch(audioSrc);
  if (!audioRes.ok) throw new Error('Failed to fetch audio for offline caching');
  const audioBlob = await audioRes.blob();

  let coverBlob: Blob | undefined;
  if (track.coverUrl) {
    try {
      const coverRes = await fetch(track.coverUrl);
      if (coverRes.ok) coverBlob = await coverRes.blob();
    } catch {
      // Optional cover art
    }
  }

  const sizeBytes = audioBlob.size + (coverBlob?.size ?? 0);
  const db = await getDb();
  await db.put('tracks', {
    id: track.id,
    track,
    audioBlob,
    coverBlob,
    sizeBytes,
    cachedAt: new Date().toISOString(),
  });
  return sizeBytes;
}

export async function removeTrackOffline(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('tracks', id);
}

export async function getOfflineAudioUrl(id: string): Promise<string | null> {
  try {
    const db = await getDb();
    const record = await db.get('tracks', id);
    if (!record) return null;
    return URL.createObjectURL(record.audioBlob);
  } catch {
    return null;
  }
}

export async function listOfflineRecords(): Promise<
  Array<{ id: string; track: Track; sizeBytes: number; cachedAt: string }>
> {
  try {
    const db = await getDb();
    const all = await db.getAll('tracks');
    return all.map((r) => ({
      id: r.id,
      track: r.track,
      sizeBytes: r.sizeBytes,
      cachedAt: r.cachedAt,
    }));
  } catch {
    return [];
  }
}

export async function clearOfflineCache(): Promise<void> {
  const db = await getDb();
  await db.clear('tracks');
}
