import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { app, BrowserWindow, globalShortcut, ipcMain, screen } from 'electron';

const ROOT_DIR = path.resolve(__dirname, '../../..');
const BOUNDS_FILE = path.join(ROOT_DIR, 'config', 'window-bounds.json');

interface SavedBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

const DEFAULT_BOUNDS: SavedBounds = {
  width: 1200,
  height: 780,
  isMaximized: false,
};

let mainWindow: BrowserWindow | null = null;
let serverProc: ChildProcess | null = null;
let isMiniPlayer = false;
let savedFullBounds: SavedBounds = { ...DEFAULT_BOUNDS };

function loadSavedBounds(): SavedBounds {
  try {
    if (!fs.existsSync(BOUNDS_FILE)) return { ...DEFAULT_BOUNDS };
    const parsed = JSON.parse(fs.readFileSync(BOUNDS_FILE, 'utf-8')) as Partial<SavedBounds>;
    const width = Math.max(640, parsed.width ?? DEFAULT_BOUNDS.width);
    const height = Math.max(480, parsed.height ?? DEFAULT_BOUNDS.height);

    // Clamp to nearest visible display in case an external monitor was unplugged
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      const display = screen.getDisplayMatching({
        x: parsed.x,
        y: parsed.y,
        width,
        height,
      });
      const area = display.workArea;
      const clampedX = Math.max(area.x, Math.min(parsed.x, area.x + area.width - 200));
      const clampedY = Math.max(area.y, Math.min(parsed.y, area.y + area.height - 150));
      return {
        x: clampedX,
        y: clampedY,
        width: Math.min(width, area.width),
        height: Math.min(height, area.height),
        isMaximized: Boolean(parsed.isMaximized),
      };
    }
    return { width, height, isMaximized: Boolean(parsed.isMaximized) };
  } catch {
    return { ...DEFAULT_BOUNDS };
  }
}

function saveWindowBounds(win: BrowserWindow): void {
  if (isMiniPlayer) return;
  try {
    fs.mkdirSync(path.dirname(BOUNDS_FILE), { recursive: true });
    const bounds = win.getNormalBounds();
    const payload: SavedBounds = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized: win.isMaximized(),
    };
    savedFullBounds = payload;
    fs.writeFileSync(BOUNDS_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  } catch {
    // Ignore bounds write failures
  }
}

async function isUrlReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureBackendRunning(): Promise<string> {
  const serverEntry = path.join(ROOT_DIR, 'apps', 'server', 'dist', 'index.js');
  if (!(await isUrlReachable('http://127.0.0.1:3001/api/health')) && fs.existsSync(serverEntry)) {
    const nodeBin = process.platform === 'win32' ? 'node.exe' : 'node';
    serverProc = spawn(nodeBin, [serverEntry], {
      cwd: path.join(ROOT_DIR, 'apps', 'server'),
      env: { ...process.env, SERVE_STATIC: '1' },
      stdio: 'ignore',
      windowsHide: true,
    });
    for (let i = 0; i < 20; i += 1) {
      if (await isUrlReachable('http://127.0.0.1:3001/api/health')) break;
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (process.env.MYSPOTIFY_DEV_URL && (await isUrlReachable(process.env.MYSPOTIFY_DEV_URL))) {
    return process.env.MYSPOTIFY_DEV_URL;
  }

  return 'http://127.0.0.1:3001';
}

function emitWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('desktop:window-state', {
    isMaximized: mainWindow.isMaximized(),
    isMiniPlayer,
  });
}

function registerMediaKeys(): void {
  const map: Array<[string, 'play-pause' | 'next' | 'prev']> = [
    ['MediaPlayPause', 'play-pause'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev'],
  ];
  for (const [accel, action] of map) {
    try {
      globalShortcut.register(accel, () => {
        mainWindow?.webContents.send('desktop:media-key', action);
      });
    } catch {
      // Ignore if another app owns the global media key
    }
  }
}

async function createWindow(): Promise<void> {
  savedFullBounds = loadSavedBounds();
  const targetUrl = await ensureBackendRunning();

  mainWindow = new BrowserWindow({
    x: savedFullBounds.x,
    y: savedFullBounds.y,
    width: savedFullBounds.width,
    height: savedFullBounds.height,
    minWidth: 340,
    minHeight: 110,
    frame: false,
    backgroundColor: '#121212',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (savedFullBounds.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    emitWindowState();
  });

  mainWindow.on('maximize', emitWindowState);
  mainWindow.on('unmaximize', emitWindowState);
  mainWindow.on('resize', () => mainWindow && saveWindowBounds(mainWindow));
  mainWindow.on('move', () => mainWindow && saveWindowBounds(mainWindow));

  await mainWindow.loadURL(targetUrl);
}

ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('window:maximize', () => {
  if (!mainWindow) return;
  if (isMiniPlayer) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});

ipcMain.handle('window:close', () => {
  mainWindow?.close();
});

ipcMain.handle('window:toggle-mini-player', () => {
  if (!mainWindow) return { isMiniPlayer: false };
  if (!isMiniPlayer) {
    saveWindowBounds(mainWindow);
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    isMiniPlayer = true;
    mainWindow.setAlwaysOnTop(true, 'floating');
    mainWindow.setResizable(false);
    mainWindow.setMinimumSize(340, 110);
    mainWindow.setSize(400, 128);
  } else {
    isMiniPlayer = false;
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(640, 480);
    mainWindow.setSize(savedFullBounds.width, savedFullBounds.height);
    if (typeof savedFullBounds.x === 'number' && typeof savedFullBounds.y === 'number') {
      mainWindow.setPosition(savedFullBounds.x, savedFullBounds.y);
    }
    if (savedFullBounds.isMaximized) mainWindow.maximize();
  }
  emitWindowState();
  return { isMiniPlayer };
});

ipcMain.handle('window:get-state', () => ({
  isMaximized: mainWindow?.isMaximized() ?? false,
  isMiniPlayer,
}));

app.whenReady().then(async () => {
  registerMediaKeys();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  serverProc?.kill();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
