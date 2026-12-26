import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { closeDb } from './db/db';
import { fileURLToPath, pathToFileURL } from 'node:url';
import log from 'electron-log';
import { registerIpcHandlers } from './ipc/handlers';
import { releaseTransfers } from './services/sftp/upload-batch';
import { LocalTerminal } from './services/terminal/local';
import { AIService } from './services/ai/ai.service';
import { SSHService } from './services/ssh/ssh.service';
import { PortForwardService } from './services/port-forward/port-forward.service';

log.transports.file.level = 'info';
log.info('Cola-ssh main process starting...');

const devUrl = !app.isPackaged && process.env.VITE_DEV_SERVER;
if (devUrl && !['127.0.0.1','localhost','[::1]'].includes(new URL(devUrl).hostname)) throw new Error('开发服务器仅限本机');
const rendererFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '../renderer/index.html');
const rendererUrl = new URL(devUrl || pathToFileURL(rendererFile));
function validUrl(value: string) {
  const url = new URL(value);
  return url.protocol === rendererUrl.protocol && url.host === rendererUrl.host && url.pathname === rendererUrl.pathname;
}
// Development previews get a fully separate database, browser storage and AI config.
const preview = !app.isPackaged && process.env.COLA_ISOLATED_PREVIEW === '1';
if (preview) {
  const profile = path.join(app.getPath('appData'), 'cola-ssh-preview-v02');
  mkdirSync(profile, { recursive: true });
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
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
    title: preview ? 'Cola-ssh · 独立预览' : 'Cola-ssh',
    autoHideMenuBar: true,
    icon: iconPath,
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: path.join(path.dirname(fileURLToPath(import.meta.url)), '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
    },
  });

  const contents = mainWindow.webContents;
  if (preview) contents.once('did-finish-load', () => { console.info('Isolated preview loaded'); mainWindow?.focus(); });
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', event => event.preventDefault());
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.session.setPermissionCheckHandler(() => false);
  contents.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(rendererFile);
  }

  const clearSessions = () => {
    releaseTransfers();
    AIService.stopAll();
    LocalTerminal.closeAll();
    PortForwardService.getInstance().stopAll();
    SSHService.getInstance().disconnectAll();
  };
  contents.on('did-start-navigation', details => {
    if (details.isMainFrame && !details.isSameDocument) clearSessions();
  });
  mainWindow.webContents.on('render-process-gone', clearSessions);
  mainWindow.on('closed', () => {
    clearSessions();
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  if (!app.isPackaged && process.platform === 'darwin') app.dock?.setIcon(iconPath);
  if (process.platform === 'win32') app.setAppUserModelId('com.cola-ssh.app');
  registerIpcHandlers(() => mainWindow, validUrl);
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

app.on('will-quit', closeDb);
