import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import log from 'electron-log';
import { registerIpcHandlers } from './ipc/handlers';
import { SSHService } from './services/ssh/ssh.service';
import { PortForwardService } from './services/port-forward/port-forward.service';

log.transports.file.level = 'info';
log.info('Cola-ssh main process starting...');

const devUrl = !app.isPackaged && process.env.VITE_DEV_SERVER;
// When previewing alongside an older build, keep Chromium's cache and localStorage
// separate. Saved SSH connections remain in the existing SQLite database.
if (devUrl && process.env.COLA_ISOLATED_PREVIEW === '1') {
  const sessionDir = path.join(app.getPath('userData'), 'preview-' + new URL(devUrl).port);
  mkdirSync(sessionDir, { recursive: true });
  app.setPath('sessionData', sessionDir);
}

let mainWindow: BrowserWindow | null = null;
const iconPath = path.join(app.getAppPath(), 'build', 'icon.png');

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: process.platform === 'darwin' ? 'hidden' : 'default',
    trafficLightPosition: { x: 16, y: 19 },
    title: 'Cola-ssh',
    icon: iconPath,
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: path.join(path.dirname(fileURLToPath(import.meta.url)), '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // In dev mode, Vite runs a dev server; in prod, load from dist/renderer
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '../renderer/index.html'));
  }

  const clearSessions = () => {
    PortForwardService.getInstance().stopAll();
    SSHService.getInstance().disconnectAll();
  };
  mainWindow.webContents.on('did-start-loading', clearSessions);
  mainWindow.webContents.on('render-process-gone', clearSessions);
  mainWindow.on('closed', () => {
    clearSessions();
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  if (!app.isPackaged && process.platform === 'darwin') app.dock.setIcon(iconPath);
  if (process.platform === 'win32') app.setAppUserModelId('com.cola-ssh.app');
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('app:get-version', () => app.getVersion());
