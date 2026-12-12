export interface DesktopWindowState {
  isMaximized: boolean;
  isMiniPlayer: boolean;
}

export interface MySpotifyDesktopBridge {
  isElectron: boolean;
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
  toggleMiniPlayer: () => Promise<{ isMiniPlayer: boolean }>;
  getState: () => Promise<DesktopWindowState>;
  onWindowStateChange: (cb: (state: DesktopWindowState) => void) => () => void;
  onMediaKey: (cb: (action: 'play-pause' | 'next' | 'prev') => void) => () => void;
}

declare global {
  interface Window {
    myspotifyDesktop?: MySpotifyDesktopBridge;
  }
}
