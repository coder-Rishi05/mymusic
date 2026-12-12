import { create } from 'zustand';
import type { Playlist, Track } from '@my-spotify/shared';

interface HomeFeed {
  recentlyPlayed: Track[];
  mostPlayed: Track[];
  newAdditions: Track[];
}

interface PlaylistState {
  playlists: Playlist[];
  activePlaylist: Playlist | null;
  activePlaylistTracks: Track[];
  likedTracks: Track[];
  likedIds: Set<string>;
  homeFeed: HomeFeed;

  fetchAll: () => Promise<void>;
  fetchPlaylists: () => Promise<void>;
  fetchLikes: () => Promise<void>;
  fetchHome: () => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist | null>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  openPlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, trackIds: string[]) => Promise<void>;
  toggleLike: (trackId: string) => Promise<void>;
  recordHistory: (trackId: string, durationListenedSec?: number) => Promise<void>;
}

export const usePlaylistStore = create<PlaylistState>((set, get) => ({
  playlists: [],
  activePlaylist: null,
  activePlaylistTracks: [],
  likedTracks: [],
  likedIds: new Set(),
  homeFeed: { recentlyPlayed: [], mostPlayed: [], newAdditions: [] },

  fetchAll: async () => {
    await Promise.all([get().fetchPlaylists(), get().fetchLikes(), get().fetchHome()]);
  },

  fetchPlaylists: async () => {
    try {
      const res = await fetch('/api/playlists');
      if (res.ok) {
        const data = (await res.json()) as { playlists: Playlist[] };
        set({ playlists: data.playlists });
      }
    } catch {
      // Offline fallback
    }
  },

  fetchLikes: async () => {
    try {
      const res = await fetch('/api/likes');
      if (res.ok) {
        const data = (await res.json()) as { tracks: Track[] };
        set({
          likedTracks: data.tracks,
          likedIds: new Set(data.tracks.map((t) => t.id)),
        });
      }
    } catch {
      // Offline fallback
    }
  },

  fetchHome: async () => {
    try {
      const res = await fetch('/api/home');
      if (res.ok) {
        const data = (await res.json()) as HomeFeed;
        set({ homeFeed: data });
      }
    } catch {
      // Offline fallback
    }
  },

  createPlaylist: async (name, description = '') => {
    const res = await fetch('/api/playlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    });
    if (!res.ok) return null;
    const { playlist } = (await res.json()) as { playlist: Playlist };
    set((s) => ({ playlists: [playlist, ...s.playlists] }));
    return playlist;
  },

  renamePlaylist: async (id, name) => {
    const res = await fetch(`/api/playlists/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return;
    const { playlist } = (await res.json()) as { playlist: Playlist };
    set((s) => ({
      playlists: s.playlists.map((p) => (p.id === id ? playlist : p)),
      activePlaylist: s.activePlaylist?.id === id ? playlist : s.activePlaylist,
    }));
  },

  deletePlaylist: async (id) => {
    const res = await fetch(`/api/playlists/${id}`, { method: 'DELETE' });
    if (!res.ok) return;
    set((s) => ({
      playlists: s.playlists.filter((p) => p.id !== id),
      activePlaylist: s.activePlaylist?.id === id ? null : s.activePlaylist,
      activePlaylistTracks: s.activePlaylist?.id === id ? [] : s.activePlaylistTracks,
    }));
  },

  openPlaylist: async (id) => {
    const res = await fetch(`/api/playlists/${id}`);
    if (!res.ok) return;
    const data = (await res.json()) as { playlist: Playlist; tracks: Track[] };
    set({ activePlaylist: data.playlist, activePlaylistTracks: data.tracks });
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    const res = await fetch(`/api/playlists/${playlistId}/tracks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId }),
    });
    if (res.ok) {
      await get().fetchPlaylists();
      if (get().activePlaylist?.id === playlistId) {
        await get().openPlaylist(playlistId);
      }
    }
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    const res = await fetch(`/api/playlists/${playlistId}/tracks/${trackId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      set((s) => ({
        activePlaylistTracks: s.activePlaylistTracks.filter((t) => t.id !== trackId),
      }));
      await get().fetchPlaylists();
    }
  },

  reorderPlaylistTracks: async (playlistId, trackIds) => {
    const trackMap = new Map(get().activePlaylistTracks.map((t) => [t.id, t]));
    const reordered = trackIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t));
    set({ activePlaylistTracks: reordered });

    await fetch(`/api/playlists/${playlistId}/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackIds }),
    });
  },

  toggleLike: async (trackId) => {
    const isLiked = get().likedIds.has(trackId);
    const nextIds = new Set(get().likedIds);
    if (isLiked) nextIds.delete(trackId);
    else nextIds.add(trackId);
    set({ likedIds: nextIds });

    await fetch(`/api/likes/${trackId}`, {
      method: isLiked ? 'DELETE' : 'POST',
    });
    await get().fetchLikes();
  },

  recordHistory: async (trackId, durationListenedSec = 0) => {
    try {
      await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId, durationListenedSec }),
      });
      await get().fetchHome();
    } catch {
      // Ignore offline history errors
    }
  },
}));
