import { create } from 'zustand';
import type { Track } from '@my-spotify/shared';

interface LibraryState {
  tracks: Track[];
  trendingTracks: Track[];
  loading: boolean;
  scanning: boolean;
  searchQuery: string;
  scanSummary: string | null;
  fetchTracks: (q?: string) => Promise<void>;
  fetchTrending: () => Promise<void>;
  setSearchQuery: (q: string) => void;
  scanLibrary: (addFolder?: string) => Promise<void>;
  scanDefaultMusicFolder: () => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  tracks: [],
  trendingTracks: [],
  loading: false,
  scanning: false,
  searchQuery: '',
  scanSummary: null,

  setSearchQuery: (q) => {
    set({ searchQuery: q });
    void get().fetchTracks(q);
  },

  fetchTracks: async (q) => {
    set({ loading: true });
    try {
      const query = (q ?? get().searchQuery).trim();
      const url = query ? `/api/tracks?q=${encodeURIComponent(query)}` : '/api/tracks';
      const res = await fetch(url);
      if (res.ok) {
        const data = (await res.json()) as { tracks: Track[] };
        set({ tracks: data.tracks, loading: false });
        return;
      }
    } catch {
      // Keep previous list if offline
    }
    set({ loading: false });
  },

  fetchTrending: async () => {
    try {
      const res = await fetch('/api/search?source=audius');
      if (res.ok) {
        const data = (await res.json()) as { audius?: Track[] };
        if (data.audius) {
          set({ trendingTracks: data.audius });
        }
      }
    } catch {
      // Ignore if offline
    }
  },

  scanLibrary: async (addFolder) => {
    set({ scanning: true, scanSummary: null });
    try {
      const payload = addFolder?.trim() ? { addFolders: [addFolder.trim()] } : {};
      const res = await fetch('/api/library/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          scannedFiles: number;
          addedOrUpdated: number;
          removed: number;
        };
        set({
          scanSummary: `Scanned ${data.scannedFiles} files (${data.addedOrUpdated} indexed, ${data.removed} removed)`,
          scanning: false,
        });
        await get().fetchTracks();
        return;
      }
    } catch {
      set({ scanSummary: 'Scan failed — check server connection', scanning: false });
      return;
    }
    set({ scanning: false });
  },

  scanDefaultMusicFolder: async () => {
    set({ scanning: true, scanSummary: null });
    try {
      const res = await fetch('/api/library/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ useDefaultMusicFolder: true }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          scannedFiles: number;
          addedOrUpdated: number;
          removed: number;
        };
        set({
          scanSummary: `Scanned your Music folder: ${data.scannedFiles} files (${data.addedOrUpdated} indexed)`,
          scanning: false,
        });
        await get().fetchTracks();
        return;
      }
    } catch {
      set({ scanSummary: 'Failed to scan Music folder', scanning: false });
      return;
    }
    set({ scanning: false });
  },
}));
