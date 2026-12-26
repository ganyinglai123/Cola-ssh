import { EventEmitter } from 'node:events';
import type { WebContents } from 'electron';
import type { SessionRequest } from '../../../shared/types/security';
import type { SSHSessionStatus } from '../../../shared/types/ssh';
import { ConnectionService } from '../connection/connection.service';
import { SSHSession, readable } from './ssh-session';

export class SSHService extends EventEmitter {
  private sessions = new Map<string, SSHSession>();
  private static instance: SSHService;

  static getInstance() { return this.instance ??= new SSHService(); }

  async connect(request: SessionRequest, owner: WebContents) {
    const { sessionId, connectionId } = request;
    if (typeof sessionId !== 'string' || !/^[\da-f-]{36}$/i.test(sessionId) || this.sessions.has(sessionId))
      throw new Error('会话标识无效或已占用');
    const session = new SSHSession(sessionId, connectionId);
    this.sessions.set(sessionId, session);
    session.on('data', payload => this.emit('ssh:data', payload));
    session.on('status', (status: SSHSessionStatus) => {
      if (this.sessions.get(sessionId) !== session) return;
      this.sessions.delete(sessionId);
      this.emit('ssh:status', status);
    });
    try {
      const config = await ConnectionService.resolve(request);
      if (session.signal.aborted) throw new Error('连接已取消');
      await session.connect(config, owner);
      await session.openShell();
      if (this.sessions.get(sessionId) !== session) throw new Error('连接已关闭');
      return { sessionId };
    } catch (error) {
      if (this.sessions.get(sessionId) === session) this.disconnect(sessionId);
      throw new Error(readable(error));
    }
  }

  disconnect(sessionId: string) {
    const session = this.sessions.get(sessionId);
    this.sessions.delete(sessionId);
    session?.removeAllListeners();
    session?.disconnect();
  }

  getSession(id: string) { return this.sessions.get(id); }

  disconnectAll() {
    for (const id of this.sessions.keys()) this.disconnect(id);
  }
}
