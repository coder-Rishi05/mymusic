import { create } from 'zustand';
import type { Track } from '@my-spotify/shared';
import {
  clearOfflineCache,
  listOfflineRecords,
  removeTrackOffline,
  saveTrackOffline,
} from '../services/offlineCache';

interface OfflineState {
  cachedIds: Set<string>;
  downloadingIds: Set<string>;
  offlineTracks: Track[];
  totalBytes: number;
  initOffline: () => Promise<void>;
  downloadTrack: (track: Track) => Promise<void>;
  removeOfflineTrack: (id: string) => Promise<void>;
  clearAllOffline: () => Promise<void>;
}

export const useOfflineStore = create<OfflineState>((set, get) => ({
  cachedIds: new Set(),
  downloadingIds: new Set(),
  offlineTracks: [],
  totalBytes: 0,

  initOffline: async () => {
    const records = await listOfflineRecords();
    set({
      cachedIds: new Set(records.map((r) => r.id)),
      offlineTracks: records.map((r) => r.track),
      totalBytes: records.reduce((acc, r) => acc + r.sizeBytes, 0),
    });
  },

  downloadTrack: async (track) => {
    if (get().downloadingIds.has(track.id)) return;
    set((s) => ({
      downloadingIds: new Set(s.downloadingIds).add(track.id),
    }));
    try {
      await saveTrackOffline(track);
      await get().initOffline();
    } finally {
      set((s) => {
        const next = new Set(s.downloadingIds);
        next.delete(track.id);
        return { downloadingIds: next };
      });
    }
  },

  removeOfflineTrack: async (id) => {
    await removeTrackOffline(id);
    await get().initOffline();
  },

  clearAllOffline: async () => {
    await clearOfflineCache();
    await get().initOffline();
  },
}));
