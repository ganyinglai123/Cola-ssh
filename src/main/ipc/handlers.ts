import { Snippets } from '../services/terminal/snippets';
import type { Snippet, TunnelDraft } from '../../shared/types/tools';
import { transferBatch, cancelTransfer, retryUpload, releaseTransfers } from '../services/sftp/upload-batch';
import path from 'node:path';
import type { SecurityAnswer, TrustedHost, SessionRequest } from '../../shared/types/security';
import { answerQuestion, forgetHost, trustedHosts } from '../services/ssh/security';
import { app, ipcMain, BrowserWindow, dialog, shell, type IpcMainInvokeEvent } from 'electron';
import { IPC_CHANNELS } from '../../shared/types/ipc';
import type { SSHConnectionConfig, SSHSessionStatus } from '../../shared/types/ssh';
import { LocalTerminal } from '../services/terminal/local';
import { SSHService } from '../services/ssh/ssh.service';
import { ConnectionService } from '../services/connection/connection.service';
import { SFTPService } from '../services/sftp/sftp.service';
import { PortForwardService } from '../services/port-forward/port-forward.service';

import { getAISettings, saveAISettings, resetAISettings } from '../services/ai/ai-settings';
import type { AIDraft, ChatRequest } from '../../shared/types/ai';
import { AIService } from '../services/ai/ai.service';

export function registerIpcHandlers(mainWindow: () => BrowserWindow | null, validUrl: (page: string) => boolean) {
  const sshService = SSHService.getInstance();
  function handle<A extends unknown[], R>(channel: string, handler: (event: IpcMainInvokeEvent, ...args: A) => R) {
    ipcMain.handle(channel, (event, ...args) => {
      const frame = event.senderFrame;
      if (!frame || event.sender !== mainWindow()?.webContents || frame !== event.sender.mainFrame || !validUrl(frame.url)) {
        throw new Error('无法识别请求来源');
      }
      return handler(event, ...args as A);
    });
  }
  handle('app:get-version', () => app.getVersion());
  handle('app:open-url', async (_event, url: string) => {
    const parsed = new URL(url);
    if (url.length > 4096 || !['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
      throw new Error('仅允许网页链接');
    await shell.openExternal(parsed.href);
  });
  handle('security:answer', (event, answer: SecurityAnswer) => answerQuestion(event.sender, answer));
  handle('security:trusted', () => trustedHosts());
  handle('security:forget', (_event, host: TrustedHost) => forgetHost(host));
  handle('security:status', () => ConnectionService.status());
  handle('security:migrate', () => ConnectionService.migrate());

  const channel = (id: string) => LocalTerminal.get(id) ?? sshService.getSession(id);
  handle('local:open', (event, id: string) => {
    if (channel(id)) throw new Error('会话已存在');
    return LocalTerminal.open(id, event.sender);
  });

  // SSH handlers
  handle('ssh:connect', async (event, config: SessionRequest) => {
    try {
      if (channel(config.sessionId)) throw new Error('会话已存在');
      return await sshService.connect(config, event.sender);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  handle('ssh:disconnect', async (_event, sessionId: string) => {
    releaseTransfers(sessionId);
    LocalTerminal.get(sessionId)?.disconnect();
    sshService.disconnect(sessionId);
    return { success: true };
  });

  handle('ssh:attach', (_event, sessionId: string) => {
    const session = channel(sessionId);
    if (!session) throw new Error('SSH 会话已关闭');
    session.attach();
    return { success: true };
  });

  handle('ssh:write', async (_event, sessionId: string, data: string | Uint8Array) => {
    if ((typeof data !== 'string' && !(data instanceof Uint8Array)) || data.length > 4 * 1024 * 1024)
      throw new Error('输入过长或格式不正确');
    channel(sessionId)?.write(typeof data === 'string' ? data : Buffer.from(data));
    return { success: true };
  });

  handle('ssh:resize', async (_event, sessionId: string, cols: number, rows: number) => {
    channel(sessionId)?.resize(cols, rows);
    return { success: true };
  });

  handle('ssh:ack', (_event, id: string, bytes: number) => channel(id)?.ack(bytes));
  handle('ssh:sample', (_event, id: string) => {
    const session = sshService.getSession(id);
    if (!session) throw new Error('SSH 会话已关闭');
    return session.sample();
  });

  // Forward SSH events to renderer
  sshService.on('ssh:data', (payload: { sessionId: string; data: Buffer }) => {
    mainWindow()?.webContents.send('ssh:data', payload);
  });

  sshService.on('ssh:status', (status: SSHSessionStatus) => {
    mainWindow()?.webContents.send('ssh:status', status);
  });

  handle(IPC_CHANNELS.APP_GET_CONNECTIONS, async () => {
    return ConnectionService.list();
  });

  handle(IPC_CHANNELS.APP_ADD_CONNECTION, async (_event, config: SSHConnectionConfig) => {
    return ConnectionService.create(config);
  });

  handle(IPC_CHANNELS.APP_UPDATE_CONNECTION, async (_event, config: SSHConnectionConfig) => {
    return ConnectionService.update(config);
  });

  handle(IPC_CHANNELS.APP_DELETE_CONNECTION, async (_event, id: string) => {
    return ConnectionService.delete(id);
  });

  handle('app:import-connections', async (_event, configs: SSHConnectionConfig[]) => {
    return ConnectionService.importMany(configs);
  });

  handle('app:export-connections', async () => {
    return ConnectionService.exportAll();
  });

  handle(IPC_CHANNELS.SFTP_LIST, async (_event, sessionId: string, remotePath: string) => {
    return SFTPService.list(sessionId, remotePath);
  });

  handle(IPC_CHANNELS.SFTP_READ, async (_event, sessionId: string, remotePath: string) => {
    return SFTPService.read(sessionId, remotePath);
  });

  handle(IPC_CHANNELS.SFTP_WRITE, async (_event, sessionId: string, remotePath: string, content: string, version: string) => {
    return SFTPService.write(sessionId, remotePath, content, version);
  });

  handle(IPC_CHANNELS.SFTP_DELETE, async (_event, sessionId: string, remotePath: string, isDir: boolean = false) => {
    return SFTPService.delete(sessionId, remotePath, isDir);
  });

  handle(IPC_CHANNELS.SFTP_MKDIR, async (_event, sessionId: string, remotePath: string) => {
    return SFTPService.mkdir(sessionId, remotePath);
  });

  handle(IPC_CHANNELS.SFTP_RENAME, async (_event, sessionId: string, oldPath: string, newPath: string) => {
    return SFTPService.rename(sessionId, oldPath, newPath);
  });

  handle(IPC_CHANNELS.SFTP_DOWNLOAD, async (event, id: string, remotePath: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)!;
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      defaultPath: path.basename(path.posix.basename(remotePath)),
    });
    if (canceled || !filePath) return false;
    const result = await transferBatch(id,remotePath,[filePath],progress => {
      if (!event.sender.isDestroyed()) event.sender.send('sftp:upload-progress',progress);
    },true);
    return !result.failed && !result.canceled;
  });

  handle(IPC_CHANNELS.SFTP_UPLOAD, async (event, id: string, folder: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)!;
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] });
    if (canceled) return false;
    return transferBatch(id, folder, filePaths, progress => {
      if (!event.sender.isDestroyed()) event.sender.send('sftp:upload-progress', progress);
    });
  });

  handle('transfer:cancel', (_event,id:string) => cancelTransfer(id));
  handle('transfer:clear', (_event,id:string) => releaseTransfers(id,true));
  handle('transfer:retry', (_event,session:string,id:string) => retryUpload(session,id));
  handle('snippets:list', () => Snippets.list());
  handle('snippets:read', (_event, id: string) => Snippets.read(id));
  handle('snippets:save', (_event, draft: Snippet) => Snippets.save(draft));
  handle('snippets:remove', (_event, id: string) => Snippets.remove(id));
  handle('port-forward:start', async (_event, config: TunnelDraft) => PortForwardService.getInstance().start(config));
  handle('port-forward:stop', async (_event, id: string) => PortForwardService.getInstance().stop(id));
  handle('port-forward:list', async () => PortForwardService.getInstance().list());


  // AI handlers
  handle('ai:settings', () => getAISettings());
  handle('ai:save', (_event, draft: AIDraft) => saveAISettings(draft));
  handle('ai:reset', () => resetAISettings());
  handle('ai:test', (_event, draft: AIDraft) => AIService.test(draft));
  handle(IPC_CHANNELS.AI_CHAT, (event, req: ChatRequest) =>
    AIService.chat(req, text => {
      if (!event.sender.isDestroyed()) event.sender.send('ai:delta', { id: req.id, text });
    }));
  handle('ai:cancel', (_event, id: string) => AIService.cancel(id));
}
