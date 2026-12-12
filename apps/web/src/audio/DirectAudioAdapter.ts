import type { Track } from '@my-spotify/shared';
import type { PlaybackEngine } from './types';
import { getOfflineAudioUrl } from '../services/offlineCache';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [6, 5, 4, 2, 0, 0, 0, 1, 2, 2],
  Pop: [-1, 2, 4, 4, 2, -1, -1, 1, 3, 4],
  Rock: [4, 3, 1, -1, -2, 0, 2, 4, 5, 5],
  Jazz: [3, 2, 1, 2, -1, -1, 0, 2, 3, 4],
  'Lo-Fi': [4, 3, 1, 0, -1, -2, -3, -4, -5, -6],
};

export class DirectAudioAdapter implements PlaybackEngine {
  private audio: HTMLAudioElement;
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private activeObjectUrl: string | null = null;

  private eqGains: number[] = new Array(EQ_FREQUENCIES.length).fill(0);
  private targetVolume = 0.85;
  private crossfadeSec = 0;

  private progressListeners = new Set<(currentTime: number, duration: number) => void>();
  private endedListeners = new Set<() => void>();
  private errorListeners = new Set<(message: string) => void>();

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';

    this.audio.addEventListener('timeupdate', () => {
      const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      for (const cb of this.progressListeners) {
        cb(this.audio.currentTime, duration);
      }
    });

    this.audio.addEventListener('loadedmetadata', () => {
      const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      for (const cb of this.progressListeners) {
        cb(this.audio.currentTime, duration);
      }
    });

    this.audio.addEventListener('ended', () => {
      for (const cb of this.endedListeners) {
        cb();
      }
    });

    this.audio.addEventListener('error', () => {
      const msg = this.audio.error?.message || 'Failed to load audio stream';
      for (const cb of this.errorListeners) {
        cb(msg);
      }
    });
  }

  private ensureAudioGraph(): void {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
    this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);

    // 10-band EQ chain
    this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
      const filter = this.audioCtx!.createBiquadFilter();
      filter.type =
        idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = this.eqGains[idx] ?? 0;
      return filter;
    });

    this.gainNode = this.audioCtx.createGain();
    this.gainNode.gain.value = this.targetVolume;

    this.analyserNode = this.audioCtx.createAnalyser();
    this.analyserNode.fftSize = 128;
    this.analyserNode.smoothingTimeConstant = 0.78;

    let current: AudioNode = this.sourceNode;
    for (const filter of this.eqFilters) {
      current.connect(filter);
      current = filter;
    }
    current.connect(this.gainNode);
    this.gainNode.connect(this.analyserNode);
    this.analyserNode.connect(this.audioCtx.destination);
  }

  setEqGains(gains: number[]): void {
    this.eqGains = gains.slice(0, EQ_FREQUENCIES.length);
    this.eqFilters.forEach((filter, idx) => {
      filter.gain.value = this.eqGains[idx] ?? 0;
    });
  }

  setCrossfadeSeconds(seconds: number): void {
    this.crossfadeSec = Math.max(0, Math.min(12, seconds));
  }

  getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode) return false;
    this.analyserNode.getByteFrequencyData(target);
    return true;
  }

  async load(track: Track): Promise<void> {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }

    const offlineUrl = await getOfflineAudioUrl(track.id);
    if (offlineUrl) {
      this.activeObjectUrl = offlineUrl;
      this.audio.src = offlineUrl;
    } else if (track.source === 'audius' && track.externalId) {
      this.audio.src = `/api/stream-external/audius/${encodeURIComponent(track.externalId)}`;
    } else if (track.streamUrl && track.streamUrl.startsWith('http')) {
      this.audio.src = `/api/proxy-stream?url=${encodeURIComponent(track.streamUrl)}`;
    } else {
      this.audio.src = track.streamUrl || `/api/stream/${track.id}`;
    }
    this.audio.load();
  }

  async play(): Promise<void> {
    this.ensureAudioGraph();
    if (this.audioCtx && this.gainNode && this.crossfadeSec > 0 && this.audio.currentTime < 0.25) {
      const now = this.audioCtx.currentTime;
      const fadeDuration = Math.min(this.crossfadeSec, 4);
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(0.02, now);
      this.gainNode.gain.linearRampToValueAtTime(this.targetVolume, now + fadeDuration);
    }
    await this.audio.play();
  }

  pause(): void {
    this.audio.pause();
  }

  seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const clamped = Math.max(0, Math.min(seconds, this.audio.duration || seconds));
    this.audio.currentTime = clamped;
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.targetVolume = clamped;
    this.audio.volume = clamped;
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setTargetAtTime(clamped, this.audioCtx.currentTime, 0.02);
    }
  }

  setMuted(muted: boolean): void {
    this.audio.muted = muted;
  }

  onProgress(cb: (currentTime: number, duration: number) => void): () => void {
    this.progressListeners.add(cb);
    return () => this.progressListeners.delete(cb);
  }

  onEnded(cb: () => void): () => void {
    this.endedListeners.add(cb);
    return () => this.endedListeners.delete(cb);
  }

  onError(cb: (message: string) => void): () => void {
    this.errorListeners.add(cb);
    return () => this.errorListeners.delete(cb);
  }

  destroy(): void {
    this.audio.pause();
    this.audio.src = '';
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    void this.audioCtx?.close();
    this.progressListeners.clear();
    this.endedListeners.clear();
    this.errorListeners.clear();
  }
}
