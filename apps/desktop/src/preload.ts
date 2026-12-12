import { contextBridge, ipcRenderer } from 'electron';

export interface DesktopWindowState {
  isMaximized: boolean;
  isMiniPlayer: boolean;
}

contextBridge.exposeInMainWorld('myspotifyDesktop', {
  isElectron: true,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  toggleMiniPlayer: () => ipcRenderer.invoke('window:toggle-mini-player'),
  getState: () => ipcRenderer.invoke('window:get-state'),
  onWindowStateChange: (cb: (state: DesktopWindowState) => void) => {
    const handler = (_ev: unknown, state: DesktopWindowState) => cb(state);
    ipcRenderer.on('desktop:window-state', handler);
    return () => ipcRenderer.off('desktop:window-state', handler);
  },
  onMediaKey: (cb: (action: 'play-pause' | 'next' | 'prev') => void) => {
    const handler = (_ev: unknown, action: 'play-pause' | 'next' | 'prev') => cb(action);
    ipcRenderer.on('desktop:media-key', handler);
    return () => ipcRenderer.off('desktop:media-key', handler);
  },
});
