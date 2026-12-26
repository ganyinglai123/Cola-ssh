import { uploadBatch } from '../services/sftp/upload-batch';
import path from 'node:path';
import { ipcMain, BrowserWindow, dialog } from 'electron';
import { IPC_CHANNELS } from '../../shared/types/ipc';
import type { SSHConnectionConfig, SSHSessionStatus } from '../../shared/types/ssh';
import { SSHService } from '../services/ssh/ssh.service';
import { ConnectionService } from '../services/connection/connection.service';
import { SFTPService } from '../services/sftp/sftp.service';
import { PortForwardService } from '../services/port-forward/port-forward.service';
import { SystemService } from '../services/system/system.service';
import { getAISettings, saveAISettings, resetAISettings } from '../services/ai/ai-settings';
import type { AIDraft } from '../../shared/types/ai';
import { AIService } from '../services/ai/ai.service';

export function registerIpcHandlers() {
  const sshService = SSHService.getInstance();
  const mainWindow = () => BrowserWindow.getAllWindows()[0];

  // SSH handlers
  ipcMain.handle('ssh:connect', async (_event, config: SSHConnectionConfig) => {
    try {
      return await sshService.connect(config);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle('ssh:disconnect', async (_event, sessionId: string) => {
    sshService.disconnect(sessionId);
    return { success: true };
  });

  ipcMain.handle('ssh:attach', (_event, sessionId: string) => {
    const session = sshService.getSession(sessionId);
    if (!session) throw new Error('SSH 会话已关闭');
    session.attach();
    return { success: true };
  });

  ipcMain.handle('ssh:write', async (_event, sessionId: string, data: string | Uint8Array) => {
    sshService.write(sessionId, typeof data === 'string' ? data : Buffer.from(data));
    return { success: true };
  });

  ipcMain.handle('ssh:resize', async (_event, sessionId: string, cols: number, rows: number) => {
    sshService.resize(sessionId, cols, rows);
    return { success: true };
  });

  ipcMain.handle('ssh:exec', async (_event, sessionId: string, command: string) => {
    try {
      return await sshService.exec(sessionId, command);
    } catch (err: any) {
      return { stdout: '', stderr: err.message, code: -1 };
    }
  });

  // Forward SSH events to renderer
  sshService.on('ssh:data', (payload: { sessionId: string; data: Buffer }) => {
    mainWindow()?.webContents.send('ssh:data', {
      sessionId: payload.sessionId,
      data: payload.data.toString('base64'),
    });
  });

  sshService.on('ssh:status', (status: SSHSessionStatus) => {
    mainWindow()?.webContents.send('ssh:status', status);
  });

  ipcMain.handle(IPC_CHANNELS.APP_GET_CONNECTIONS, async () => {
    return ConnectionService.list();
  });

  ipcMain.handle(IPC_CHANNELS.APP_ADD_CONNECTION, async (_event, config: SSHConnectionConfig) => {
    return ConnectionService.create(config);
  });

  ipcMain.handle(IPC_CHANNELS.APP_UPDATE_CONNECTION, async (_event, config: SSHConnectionConfig) => {
    return ConnectionService.update(config);
  });

  ipcMain.handle(IPC_CHANNELS.APP_DELETE_CONNECTION, async (_event, id: string) => {
    return ConnectionService.delete(id);
  });

  ipcMain.handle('app:import-connections', async (_event, configs: SSHConnectionConfig[]) => {
    return ConnectionService.importMany(configs);
  });

  ipcMain.handle('app:export-connections', async () => {
    return ConnectionService.exportAll();
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_LIST, async (_event, sessionId: string, remotePath: string) => {
    return SFTPService.list(sessionId, remotePath);
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_READ, async (_event, sessionId: string, remotePath: string) => {
    return SFTPService.read(sessionId, remotePath);
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_WRITE, async (_event, sessionId: string, remotePath: string, content: string) => {
    return SFTPService.write(sessionId, remotePath, content);
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_DELETE, async (_event, sessionId: string, remotePath: string, isDir = false) => {
    return SFTPService.delete(sessionId, remotePath, isDir);
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_MKDIR, async (_event, sessionId: string, remotePath: string) => {
    return SFTPService.mkdir(sessionId, remotePath);
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_RENAME, async (_event, sessionId: string, oldPath: string, newPath: string) => {
    return SFTPService.rename(sessionId, oldPath, newPath);
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_DOWNLOAD, async (event, id: string, remotePath: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)!;
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      defaultPath: path.basename(path.posix.basename(remotePath)),
    });
    if (canceled || !filePath) return false;
    await SFTPService.download(id, remotePath, filePath);
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.SFTP_UPLOAD, async (event, id: string, folder: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)!;
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] });
    if (canceled) return false;
    return uploadBatch(id, folder, filePaths, progress => {
      if (!event.sender.isDestroyed()) event.sender.send('sftp:upload-progress', progress);
    });
  });

  // Terminal handlers (placeholder for Phase 2 local terminal)
  ipcMain.handle('terminal:create', async (_event, options: any) => {
    return { termId: 'default' };
  });

  ipcMain.handle('port-forward:start', async (_event, config: any) => PortForwardService.getInstance().start(config));
  ipcMain.handle('port-forward:stop', async (_event, id: string) => PortForwardService.getInstance().stop(id));
  ipcMain.handle('port-forward:list', async () => PortForwardService.getInstance().list());
  ipcMain.handle('system:get-stats', async () => SystemService.getStats());

  // AI handlers
  ipcMain.handle('ai:settings', () => getAISettings());
  ipcMain.handle('ai:save', (_event, draft: AIDraft) => saveAISettings(draft));
  ipcMain.handle('ai:reset', () => resetAISettings());
  ipcMain.handle('ai:test', (_event, draft: AIDraft) => AIService.test(draft));
  ipcMain.handle(IPC_CHANNELS.AI_CHAT, async (_event, messages: any[]) => AIService.chat(messages));
  ipcMain.handle(IPC_CHANNELS.AI_EXPLAIN, async (_event, command: string) => AIService.explain(command));
}