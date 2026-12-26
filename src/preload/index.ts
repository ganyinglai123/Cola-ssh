import type { UploadEvent } from '../shared/types/upload';
import type { AISettings, AIDraft } from '../shared/types/ai';
import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/types/ipc';
import type { SSHConnectionConfig, SSHSessionStatus } from '../shared/types/ssh';

const api = {
  platform: process.platform,
  // SSH
  sshConnect: (config: SSHConnectionConfig) => ipcRenderer.invoke(IPC_CHANNELS.SSH_CONNECT, config),
  sshDisconnect: (sessionId: string) => ipcRenderer.invoke(IPC_CHANNELS.SSH_DISCONNECT, sessionId),
  sshAttach: (sessionId: string) => ipcRenderer.invoke('ssh:attach', sessionId),
  sshWrite: (sessionId: string, data: string | Uint8Array) => ipcRenderer.invoke('ssh:write', sessionId, data),
  sshResize: (sessionId: string, cols: number, rows: number) => ipcRenderer.invoke('ssh:resize', sessionId, cols, rows),
  sshExec: (sessionId: string, command: string) => ipcRenderer.invoke(IPC_CHANNELS.SSH_EXEC, sessionId, command),
  onSshData: (callback: (data: { sessionId: string; data: string }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: { sessionId: string; data: string }) => callback(data);
    ipcRenderer.on(IPC_CHANNELS.SSH_DATA, listener);
    return () => { ipcRenderer.off(IPC_CHANNELS.SSH_DATA, listener); };
  },
  onSshStatus: (callback: (status: SSHSessionStatus) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: SSHSessionStatus) => callback(data);
    ipcRenderer.on(IPC_CHANNELS.SSH_STATUS, listener);
    return () => { ipcRenderer.off(IPC_CHANNELS.SSH_STATUS, listener); };
  },

  // SFTP
  onUploadProgress: (callback: (data: UploadEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: UploadEvent) => callback(progress);
    ipcRenderer.on('sftp:upload-progress', listener);
    return () => { ipcRenderer.off('sftp:upload-progress', listener); };
  },
  sftpList: (sessionId: string, path: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_LIST, sessionId, path),
  sftpRead: (sessionId: string, path: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_READ, sessionId, path),
  sftpWrite: (sessionId: string, path: string, content: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_WRITE, sessionId, path, content),
  sftpDelete: (sessionId: string, path: string, isDir = false) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_DELETE, sessionId, path, isDir),
  sftpMkdir: (sessionId: string, path: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_MKDIR, sessionId, path),
  sftpRename: (sessionId: string, oldPath: string, newPath: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_RENAME, sessionId, oldPath, newPath),
  sftpDownload: (sessionId: string, remotePath: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_DOWNLOAD, sessionId, remotePath),
  sftpUpload: (sessionId: string, folder: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_UPLOAD, sessionId, folder),

  // Terminal
  terminalCreate: (options: any) => ipcRenderer.invoke(IPC_CHANNELS.TERM_CREATE, options),
  terminalResize: (termId: string, cols: number, rows: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.TERM_RESIZE, termId, cols, rows),
  terminalClose: (termId: string) => ipcRenderer.invoke(IPC_CHANNELS.TERM_CLOSE, termId),

  // App
  getConnections: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_CONNECTIONS),
  addConnection: (config: SSHConnectionConfig) => ipcRenderer.invoke(IPC_CHANNELS.APP_ADD_CONNECTION, config),
  updateConnection: (config: SSHConnectionConfig) => ipcRenderer.invoke(IPC_CHANNELS.APP_UPDATE_CONNECTION, config),
  deleteConnection: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.APP_DELETE_CONNECTION, id),
  importConnections: (configs: SSHConnectionConfig[]) => ipcRenderer.invoke('app:import-connections', configs),
  exportConnections: () => ipcRenderer.invoke('app:export-connections'),

  // Port forwarding
  startPortForward: (config: any) => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_START, config),
  stopPortForward: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_STOP, id),
  listPortForwards: () => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_LIST),

  // System monitoring
  getSystemStats: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_STATS),

  // AI
  getAISettings: (): Promise<AISettings> => ipcRenderer.invoke('ai:settings'),
  saveAISettings: (draft: AIDraft): Promise<AISettings> => ipcRenderer.invoke('ai:save', draft),
  resetAISettings: (): Promise<AISettings> => ipcRenderer.invoke('ai:reset'),
  testAISettings: (draft: AIDraft): Promise<boolean> => ipcRenderer.invoke('ai:test', draft),
  aiChat: (messages: any[]) => ipcRenderer.invoke(IPC_CHANNELS.AI_CHAT, messages),
  aiExplain: (command: string) => ipcRenderer.invoke(IPC_CHANNELS.AI_EXPLAIN, command),

  // App info
  getVersion: () => ipcRenderer.invoke('app:get-version'),
};

contextBridge.exposeInMainWorld('cola', api);

export type ColaApi = typeof api;