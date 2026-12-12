import type { Track } from '@my-spotify/shared';
import type { PlaybackEngine } from './types';

interface YTPlayer {
  loadVideoById(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

interface YTNamespace {
  Player: new (
    elementId: string,
    options: {
      height: string;
      width: string;
      videoId?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayer;
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const win = window as unknown as {
      YT?: YTNamespace;
      onYouTubeIframeAPIReady?: () => void;
    };
    if (win.YT?.Player) {
      resolve(win.YT);
      return;
    }

    const prevCallback = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      if (win.YT) resolve(win.YT);
    };

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    document.head.appendChild(script);
  });

  return ytApiPromise;
}

export class YouTubeIFrameAdapter implements PlaybackEngine {
  private player: YTPlayer | null = null;
  private readyPromise: Promise<YTPlayer> | null = null;
  private pollTimer: number | null = null;

  private progressListeners = new Set<(currentTime: number, duration: number) => void>();
  private endedListeners = new Set<() => void>();
  private errorListeners = new Set<(message: string) => void>();

  private async ensurePlayer(initialVideoId?: string): Promise<YTPlayer> {
    if (this.player) return this.player;
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = (async () => {
      const YT = await loadYouTubeApi();
      let mount = document.getElementById('myspotify-yt-mount');
      if (!mount) {
        mount = document.createElement('div');
        mount.id = 'myspotify-yt-mount';
        mount.style.position = 'fixed';
        mount.style.width = '1px';
        mount.style.height = '1px';
        mount.style.opacity = '0.001';
        mount.style.pointerEvents = 'none';
        mount.style.bottom = '0';
        mount.style.right = '0';
        document.body.appendChild(mount);
      }

      return new Promise<YTPlayer>((resolve) => {
        const instance = new YT.Player('myspotify-yt-mount', {
          height: '1',
          width: '1',
          videoId: initialVideoId,
          playerVars: { autoplay: 0, controls: 0, modestbranding: 1, rel: 0 },
          events: {
            onReady: () => {
              this.player = instance;
              resolve(instance);
            },
            onStateChange: (ev) => {
              if (ev.data === 1) {
                this.startPolling();
              } else if (ev.data === 2) {
                this.stopPolling();
              } else if (ev.data === 0) {
                this.stopPolling();
                for (const cb of this.endedListeners) cb();
              }
            },
            onError: () => {
              this.stopPolling();
              for (const cb of this.errorListeners) {
                cb('YouTube playback failed or video is unavailable for embed');
              }
            },
          },
        });
      });
    })();

    return this.readyPromise;
  }

  private startPolling(): void {
    this.stopPolling();
    this.pollTimer = window.setInterval(() => {
      if (!this.player) return;
      const cur = this.player.getCurrentTime() || 0;
      const dur = this.player.getDuration() || 0;
      for (const cb of this.progressListeners) cb(cur, dur);
    }, 300);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async load(track: Track): Promise<void> {
    const videoId = track.externalId || track.id.replace(/^youtube_/, '');
    const player = await this.ensurePlayer(videoId);
    player.loadVideoById(videoId);
  }

  async play(): Promise<void> {
    const player = await this.ensurePlayer();
    player.playVideo();
  }

  pause(): void {
    this.stopPolling();
    this.player?.pauseVideo();
  }

  seek(seconds: number): void {
    this.player?.seekTo(seconds, true);
  }

  setVolume(volume: number): void {
    this.player?.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
  }

  setMuted(muted: boolean): void {
    if (muted) this.player?.mute();
    else this.player?.unMute();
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
    this.stopPolling();
    this.player?.destroy();
    this.player = null;
    this.progressListeners.clear();
    this.endedListeners.clear();
    this.errorListeners.clear();
  }
}
