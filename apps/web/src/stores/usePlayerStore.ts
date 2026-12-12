import { create } from 'zustand';
import type { Track } from '@my-spotify/shared';
import { DirectAudioAdapter, EQ_PRESETS } from '../audio/DirectAudioAdapter';
import { YouTubeIFrameAdapter } from '../audio/YouTubeIFrameAdapter';
import type { PlaybackEngine } from '../audio/types';

export type RepeatMode = 'off' | 'all' | 'one';

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;

  eqPreset: string;
  eqGains: number[];
  crossfadeSec: number;
  sleepTimerEndsAt: number | null;

  playTrack: (track: Track, newQueue?: Track[]) => Promise<void>;
  togglePlay: () => Promise<void>;
  playNext: (fromEnded?: boolean) => Promise<void>;
  playPrev: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (track: Track) => void;
  playNextInQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  playAtQueueIndex: (index: number) => Promise<void>;
  clearQueue: () => void;
  setEqPreset: (preset: string) => void;
  setEqBand: (index: number, db: number) => void;
  setCrossfadeSec: (sec: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  getAnalyserData: (target: Uint8Array<ArrayBuffer>) => boolean;
  clearError: () => void;
}

const directEngine = new DirectAudioAdapter();
const youtubeEngine = new YouTubeIFrameAdapter();

function adapterFor(track: Track | null): PlaybackEngine {
  return track?.source === 'youtube' ? youtubeEngine : directEngine;
}

async function ensureExternalTrackPersisted(track: Track): Promise<void> {
  if (track.source === 'local') return;
  try {
    await fetch('/api/tracks/external', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(track),
    });
  } catch {
    // Non-fatal if offline
  }
}

let sleepTimeoutId: number | null = null;

export const usePlayerStore = create<PlayerState>((set, get) => {
  const bindEngineEvents = (engine: PlaybackEngine, sourceType: 'direct' | 'youtube') => {
    engine.onProgress((currentTime, duration) => {
      const cur = get().currentTrack;
      const matches =
        sourceType === 'youtube' ? cur?.source === 'youtube' : cur?.source !== 'youtube';
      if (!matches) return;
      set({ currentTime, duration: duration || cur?.durationSec || 0 });
    });

    engine.onEnded(() => {
      const cur = get().currentTrack;
      const matches =
        sourceType === 'youtube' ? cur?.source === 'youtube' : cur?.source !== 'youtube';
      if (!matches) return;
      void get().playNext(true);
    });

    engine.onError((message) => {
      const cur = get().currentTrack;
      const matches =
        sourceType === 'youtube' ? cur?.source === 'youtube' : cur?.source !== 'youtube';
      if (!matches) return;
      set({ isPlaying: false, error: message });
    });
  };

  bindEngineEvents(directEngine, 'direct');
  bindEngineEvents(youtubeEngine, 'youtube');

  return {
    currentTrack: null,
    queue: [],
    queueIndex: -1,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    muted: false,
    shuffle: false,
    repeat: 'off',
    error: null,
    eqPreset: 'Flat',
    eqGains: [...EQ_PRESETS.Flat],
    crossfadeSec: 0,
    sleepTimerEndsAt: null,

    playTrack: async (track, newQueue) => {
      const prevTrack = get().currentTrack;
      if (prevTrack && prevTrack.source !== track.source) {
        adapterFor(prevTrack).pause();
      }

      const queue = newQueue ?? (get().queue.length > 0 ? get().queue : [track]);
      const foundIndex = queue.findIndex((t) => t.id === track.id);
      const nextQueue = foundIndex >= 0 ? queue : [...queue, track];
      const nextIndex = foundIndex >= 0 ? foundIndex : nextQueue.length - 1;

      set({
        currentTrack: track,
        queue: nextQueue,
        queueIndex: nextIndex,
        currentTime: 0,
        duration: track.durationSec || 0,
        error: null,
      });

      void ensureExternalTrackPersisted(track);

      try {
        const engine = adapterFor(track);
        await engine.load(track);
        engine.setVolume(get().volume);
        engine.setMuted(get().muted);
        await engine.play();
        set({ isPlaying: true });
      } catch (err) {
        set({
          isPlaying: false,
          error: err instanceof Error ? err.message : 'Unable to play track',
        });
      }
    },

    togglePlay: async () => {
      const { currentTrack, isPlaying } = get();
      if (!currentTrack) return;
      const engine = adapterFor(currentTrack);

      if (isPlaying) {
        engine.pause();
        set({ isPlaying: false });
      } else {
        try {
          await engine.play();
          set({ isPlaying: true, error: null });
        } catch (err) {
          set({
            isPlaying: false,
            error: err instanceof Error ? err.message : 'Playback failed',
          });
        }
      }
    },

    playNext: async (fromEnded = false) => {
      const { queue, queueIndex, repeat, shuffle, currentTrack } = get();
      if (queue.length === 0) return;

      if (fromEnded && repeat === 'one' && currentTrack) {
        const engine = adapterFor(currentTrack);
        engine.seek(0);
        await engine.play();
        set({ isPlaying: true, currentTime: 0 });
        return;
      }

      let nextIndex = queueIndex + 1;
      if (shuffle && queue.length > 1) {
        do {
          nextIndex = Math.floor(Math.random() * queue.length);
        } while (nextIndex === queueIndex);
      } else if (nextIndex >= queue.length) {
        if (repeat === 'all') {
          nextIndex = 0;
        } else {
          set({ isPlaying: false });
          return;
        }
      }

      const nextTrack = queue[nextIndex];
      if (nextTrack) {
        await get().playTrack(nextTrack, queue);
      }
    },

    playPrev: async () => {
      const { queue, queueIndex, currentTime, repeat, currentTrack } = get();
      if (queue.length === 0) return;

      if (currentTime > 3 && currentTrack) {
        adapterFor(currentTrack).seek(0);
        set({ currentTime: 0 });
        return;
      }

      let prevIndex = queueIndex - 1;
      if (prevIndex < 0) {
        prevIndex = repeat === 'all' ? queue.length - 1 : 0;
      }

      const prevTrack = queue[prevIndex];
      if (prevTrack) {
        await get().playTrack(prevTrack, queue);
      }
    },

    seek: (seconds) => {
      adapterFor(get().currentTrack).seek(seconds);
      set({ currentTime: seconds });
    },

    setVolume: (volume) => {
      const clamped = Math.max(0, Math.min(1, volume));
      directEngine.setVolume(clamped);
      youtubeEngine.setVolume(clamped);
      const muted = clamped === 0;
      directEngine.setMuted(muted);
      youtubeEngine.setMuted(muted);
      set({ volume: clamped, muted });
    },

    toggleMute: () => {
      const nextMuted = !get().muted;
      directEngine.setMuted(nextMuted);
      youtubeEngine.setMuted(nextMuted);
      set({ muted: nextMuted });
    },

    toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

    cycleRepeat: () =>
      set((s) => ({
        repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off',
      })),

    addToQueue: (track) =>
      set((s) => ({
        queue: [...s.queue, track],
      })),

    playNextInQueue: (track) =>
      set((s) => {
        const nextQueue = [...s.queue];
        const insertAt = s.queueIndex >= 0 ? s.queueIndex + 1 : 0;
        nextQueue.splice(insertAt, 0, track);
        return { queue: nextQueue };
      }),

    removeFromQueue: (index) =>
      set((s) => {
        if (index < 0 || index >= s.queue.length) return s;
        const nextQueue = s.queue.filter((_, i) => i !== index);
        let nextIndex = s.queueIndex;
        if (index < s.queueIndex) nextIndex -= 1;
        else if (index === s.queueIndex) nextIndex = Math.min(nextIndex, nextQueue.length - 1);
        return { queue: nextQueue, queueIndex: nextIndex };
      }),

    playAtQueueIndex: async (index) => {
      const target = get().queue[index];
      if (!target) return;
      await get().playTrack(target, get().queue);
    },

    clearQueue: () =>
      set((s) => ({
        queue: s.currentTrack ? [s.currentTrack] : [],
        queueIndex: s.currentTrack ? 0 : -1,
      })),

    setEqPreset: (preset) => {
      const gains = [...(EQ_PRESETS[preset] ?? EQ_PRESETS.Flat)];
      directEngine.setEqGains(gains);
      set({ eqPreset: preset, eqGains: gains });
    },

    setEqBand: (index, db) => {
      const next = [...get().eqGains];
      next[index] = Math.max(-12, Math.min(12, db));
      directEngine.setEqGains(next);
      set({ eqPreset: 'Custom', eqGains: next });
    },

    setCrossfadeSec: (sec) => {
      const clamped = Math.max(0, Math.min(12, sec));
      directEngine.setCrossfadeSeconds(clamped);
      set({ crossfadeSec: clamped });
    },

    setSleepTimer: (minutes) => {
      if (sleepTimeoutId !== null) {
        window.clearTimeout(sleepTimeoutId);
        sleepTimeoutId = null;
      }
      if (!minutes || minutes <= 0) {
        set({ sleepTimerEndsAt: null });
        return;
      }
      const endsAt = Date.now() + minutes * 60_000;
      set({ sleepTimerEndsAt: endsAt });
      sleepTimeoutId = window.setTimeout(() => {
        const cur = get().currentTrack;
        if (cur) adapterFor(cur).pause();
        set({ isPlaying: false, sleepTimerEndsAt: null });
        sleepTimeoutId = null;
      }, minutes * 60_000);
    },

    getAnalyserData: (target) => {
      if (get().currentTrack?.source === 'youtube') return false;
      return directEngine.getFrequencyData(target);
    },

    clearError: () => set({ error: null }),
  };
});
