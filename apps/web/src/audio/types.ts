import type { Track } from '@my-spotify/shared';

export interface PlaybackEngine {
  load(track: Track): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  setVolume(volume: number): void; // 0.0 to 1.0
  setMuted(muted: boolean): void;
  onProgress(cb: (currentTime: number, duration: number) => void): () => void;
  onEnded(cb: () => void): () => void;
  onError(cb: (message: string) => void): () => void;
  destroy(): void;
}
