import type { SessionRequest } from '@shared/types/security';
import type { ColaApi } from '../../preload/index';

declare global {
  interface Window {
    cola: ColaApi;
  }
}

export function getColaApi(): ColaApi {
  if (typeof window !== 'undefined' && window.cola) {
    return window.cola;
  }
  throw new Error('Cola API not available. Make sure you are running in Electron.');
}

export const cola = {
  connect: (config: SessionRequest) => getColaApi().sshConnect(config),
  disconnect: (sessionId: string) => getColaApi().sshDisconnect(sessionId),
  attach: (sessionId: string) => getColaApi().sshAttach(sessionId),
  write: (sessionId: string, data: string | Uint8Array) => getColaApi().sshWrite(sessionId, data),
  resize: (sessionId: string, cols: number, rows: number) => getColaApi().sshResize(sessionId, cols, rows),
  sample: (id: string) => getColaApi().sshSample(id),
  onData: (id: string, callback: (data: Uint8Array) => void) => getColaApi().onSshData(id, callback),
  onStatus: (callback: (status: any) => void) => getColaApi().onSshStatus(callback),
  getConnections: () => getColaApi().getConnections(),
  addConnection: (config: any) => getColaApi().addConnection(config),
  updateConnection: (config: any) => getColaApi().updateConnection(config),
  deleteConnection: (id: string) => getColaApi().deleteConnection(id),
  importConnections: (configs: any[]) => getColaApi().importConnections(configs),
  exportConnections: () => getColaApi().exportConnections(),
  sftpList: (sessionId: string, remotePath: string) => getColaApi().sftpList(sessionId, remotePath),
  sftpRead: (sessionId: string, remotePath: string) => getColaApi().sftpRead(sessionId, remotePath),
  sftpWrite: (sessionId: string, remotePath: string, content: string, version: string) => getColaApi().sftpWrite(sessionId, remotePath, content, version),
  sftpDelete: (sessionId: string, remotePath: string, isDir = false) => getColaApi().sftpDelete(sessionId, remotePath, isDir),
  sftpMkdir: (sessionId: string, remotePath: string) => getColaApi().sftpMkdir(sessionId, remotePath),
  sftpRename: (sessionId: string, oldPath: string, newPath: string) => getColaApi().sftpRename(sessionId, oldPath, newPath),
  sftpDownload: (sessionId: string, remotePath: string) => getColaApi().sftpDownload(sessionId, remotePath),
  sftpUpload: (sessionId: string, folder: string) => getColaApi().sftpUpload(sessionId, folder),
  startPortForward: (config: any) => getColaApi().startPortForward(config),
  stopPortForward: (id: string) => getColaApi().stopPortForward(id),
  listPortForwards: () => getColaApi().listPortForwards(),

};
