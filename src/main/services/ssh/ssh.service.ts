import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import log from 'electron-log';
import type { SSHConnectionConfig, SSHSessionStatus } from '../../../shared/types/ssh';
import { SSHSession } from './ssh-session';

export class SSHService extends EventEmitter {
  private sessions = new Map<string, SSHSession>();
  private static instance: SSHService;

  static getInstance(): SSHService {
    if (!SSHService.instance) {
      SSHService.instance = new SSHService();
    }
    return SSHService.instance;
  }

  async connect(config: SSHConnectionConfig): Promise<{ sessionId: string }> {
    const sessionId = config.id || randomUUID();

    // Close existing session for this connection
    const existing = this.sessions.get(sessionId);
    if (existing) {
      existing.removeAllListeners();
      existing.disconnect();
    }

    const session = new SSHSession({ ...config, id: sessionId });
    this.sessions.set(sessionId, session);

    // Forward events to global event emitter
    session.on('data', (payload: any) => this.emit('ssh:data', payload));
    session.on('status', (status: SSHSessionStatus) => {
      if (this.sessions.get(sessionId) !== session) return;
      this.sessions.delete(sessionId);
      this.emit('ssh:status', status);
    });

    try {
      await session.connect();
      await session.openShell();
      if (this.sessions.get(sessionId) !== session) throw new Error('连接已关闭');
      log.info(`SSH service: session ${sessionId} ready`);
      return { sessionId };
    } catch (err: any) {
      log.error(`SSH service: connect failed for ${sessionId}:`, err.message);
      if (this.sessions.get(sessionId) === session) this.disconnect(sessionId);
      throw err;
    }
  }

  disconnect(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.removeAllListeners();
      session.disconnect();
      this.sessions.delete(sessionId);
      log.info(`SSH service: session ${sessionId} disconnected`);
    }
  }

  write(sessionId: string, data: string | Buffer): void {
    this.sessions.get(sessionId)?.write(data);
  }

  resize(sessionId: string, cols: number, rows: number): void {
    this.sessions.get(sessionId)?.resize(cols, rows);
  }

  async exec(sessionId: string, command: string) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`SSH session ${sessionId} not found`);
    return session.exec(command);
  }

  getSession(sessionId: string): SSHSession | undefined {
    return this.sessions.get(sessionId);
  }

  disconnectAll(): void {
    for (const [id, session] of this.sessions) {
      session.removeAllListeners();
      session.disconnect();
    }
    this.sessions.clear();
  }
}