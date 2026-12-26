import type { Snippet, SnippetInfo, Tunnel, TunnelDraft } from '../shared/types/tools';
import type { UploadEvent } from '../shared/types/upload';
import type { AISettings, AIDraft, ChatRequest, ChatDelta } from '../shared/types/ai';
import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/types/ipc';
import type { SSHConnectionConfig, SSHSessionStatus } from '../shared/types/ssh';

import type { SecurityAnswer, SecurityQuestion, SessionRequest, TrustedHost, VaultStatus } from '../shared/types/security';

function subscribe<T>(channel: string, callback: (data: T) => void) {
  const listener = (_event: Electron.IpcRendererEvent, data: T) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => { ipcRenderer.off(channel, listener); };
}

const api = {
  openUrl: (url: string): Promise<void> => ipcRenderer.invoke('app:open-url', url),
  onQuestion: (callback: (q: SecurityQuestion) => void) => subscribe('security:question', callback),
  onDismiss: (callback: (id: string) => void) => subscribe('security:dismiss', callback),
  answer: (value: SecurityAnswer): Promise<boolean> => ipcRenderer.invoke('security:answer', value),
  trustedHosts: (): Promise<TrustedHost[]> => ipcRenderer.invoke('security:trusted'),
  forgetHost: (host: TrustedHost): Promise<boolean> => ipcRenderer.invoke('security:forget', host),
  vaultStatus: (): Promise<VaultStatus> => ipcRenderer.invoke('security:status'),
  migratePasswords: (): Promise<SSHConnectionConfig[]> => ipcRenderer.invoke('security:migrate'),
  platform: process.platform,
  localOpen: (id: string): Promise<{sessionId: string; shell: string}> => ipcRenderer.invoke('local:open', id),
  // SSH
  sshConnect: (config: SessionRequest): Promise<{ sessionId?: string; error?: string }> => ipcRenderer.invoke(IPC_CHANNELS.SSH_CONNECT, config),
  sshDisconnect: (sessionId: string) => ipcRenderer.invoke(IPC_CHANNELS.SSH_DISCONNECT, sessionId),
  sshAttach: (sessionId: string) => ipcRenderer.invoke('ssh:attach', sessionId),
  sshWrite: (sessionId: string, data: string | Uint8Array) => ipcRenderer.invoke('ssh:write', sessionId, data),
  sshResize: (sessionId: string, cols: number, rows: number) => ipcRenderer.invoke('ssh:resize', sessionId, cols, rows),
  sshSample: (id: string): Promise<{ stdout: string; code: number | null }> => ipcRenderer.invoke('ssh:sample', id),
  sshAck: (id: string, bytes: number): Promise<void> => ipcRenderer.invoke('ssh:ack', id, bytes),
  onSshData: (id: string, callback: (data: Uint8Array) => void) =>
    subscribe<{ sessionId: string; data: Uint8Array }>(IPC_CHANNELS.SSH_DATA, payload => {
      if (payload.sessionId === id) callback(payload.data);
    }),
  onSshStatus: (callback: (status: SSHSessionStatus) => void) => subscribe(IPC_CHANNELS.SSH_STATUS, callback),

  cancelTransfer: (id:string) => ipcRenderer.invoke('transfer:cancel',id),
  clearTransfers: (id:string) => ipcRenderer.invoke('transfer:clear',id),
  retryUpload: (session:string,id:string) => ipcRenderer.invoke('transfer:retry',session,id),
  // SFTP
  onUploadProgress: (callback: (data: UploadEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: UploadEvent) => callback(progress);
    ipcRenderer.on('sftp:upload-progress', listener);
    return () => { ipcRenderer.off('sftp:upload-progress', listener); };
  },
  sftpList: (sessionId: string, path: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_LIST, sessionId, path),
  sftpRead: (sessionId: string, path: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_READ, sessionId, path),
  sftpWrite: (sessionId: string, path: string, content: string, version: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_WRITE, sessionId, path, content, version),
  sftpDelete: (sessionId: string, path: string, isDir = false) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_DELETE, sessionId, path, isDir),
  sftpMkdir: (sessionId: string, path: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_MKDIR, sessionId, path),
  sftpRename: (sessionId: string, oldPath: string, newPath: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_RENAME, sessionId, oldPath, newPath),
  sftpDownload: (sessionId: string, remotePath: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_DOWNLOAD, sessionId, remotePath),
  sftpUpload: (sessionId: string, folder: string) => ipcRenderer.invoke(IPC_CHANNELS.SFTP_UPLOAD, sessionId, folder),

  // App
  getConnections: (): Promise<SSHConnectionConfig[]> => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_CONNECTIONS),
  addConnection: (config: SSHConnectionConfig): Promise<SSHConnectionConfig> => ipcRenderer.invoke(IPC_CHANNELS.APP_ADD_CONNECTION, config),
  updateConnection: (config: SSHConnectionConfig): Promise<SSHConnectionConfig> => ipcRenderer.invoke(IPC_CHANNELS.APP_UPDATE_CONNECTION, config),
  deleteConnection: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.APP_DELETE_CONNECTION, id),
  importConnections: (configs: SSHConnectionConfig[]): Promise<SSHConnectionConfig[]> => ipcRenderer.invoke('app:import-connections', configs),
  exportConnections: () => ipcRenderer.invoke('app:export-connections'),

  snippets: (): Promise<SnippetInfo[]> => ipcRenderer.invoke('snippets:list'),
  readSnippet: (id: string): Promise<Snippet> => ipcRenderer.invoke('snippets:read', id),
  saveSnippet: (draft: Snippet): Promise<SnippetInfo[]> => ipcRenderer.invoke('snippets:save', draft),
  deleteSnippet: (id: string): Promise<SnippetInfo[]> => ipcRenderer.invoke('snippets:remove', id),

  // Port forwarding
  startPortForward: (config: TunnelDraft): Promise<Tunnel> => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_START, config),
  stopPortForward: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_STOP, id),
  listPortForwards: (): Promise<Tunnel[]> => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_LIST),

  // AI
  getAISettings: (): Promise<AISettings> => ipcRenderer.invoke('ai:settings'),
  saveAISettings: (draft: AIDraft): Promise<AISettings> => ipcRenderer.invoke('ai:save', draft),
  resetAISettings: (): Promise<AISettings> => ipcRenderer.invoke('ai:reset'),
  testAISettings: (draft: AIDraft): Promise<boolean> => ipcRenderer.invoke('ai:test', draft),
  aiChat: (request: ChatRequest): Promise<{ content: string }> => ipcRenderer.invoke(IPC_CHANNELS.AI_CHAT, request),
  aiCancel: (id: string) => ipcRenderer.invoke('ai:cancel', id),
  onChatDelta: (cb: (event: ChatDelta) => void) => subscribe('ai:delta', cb),

  // App info
  getVersion: () => ipcRenderer.invoke('app:get-version'),
};

contextBridge.exposeInMainWorld('cola', api);

export type ColaApi = typeof api;
