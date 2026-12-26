import { Client, type ClientChannel, type SFTPWrapper } from 'ssh2';
import { EventEmitter, once } from 'node:events';
import type { SSHConnectionConfig, SSHSessionStatus } from '../../../shared/types/ssh';
import { buildSSHOptions } from './ssh-auth';

export class SSHSession extends EventEmitter {
  public sessionId: string;
  public conn: Client;
  private stream: ClientChannel | null = null;
  private sftp: Promise<SFTPWrapper> | null = null;
  private connectionConfig: SSHConnectionConfig;

  private isDisposed = false;

  constructor(config: SSHConnectionConfig) {
    super();
    this.sessionId = config.id;
    this.connectionConfig = config;
    this.conn = new Client();
    this.conn.on('error', (err) => this.finish(err));
    this.conn.once('close', () => this.finish());
  }

  private finish(err?: Error) {
    if (this.isDisposed) return;
    this.disconnect();
    this.emit('status', {
      sessionId: this.sessionId,
      connectionId: this.connectionConfig.id,
      status: err ? 'error' : 'disconnected',
      error: err?.message,
      disconnectedAt: Date.now(),
    } satisfies SSHSessionStatus);
  }

  async connect(): Promise<void> {
    const opts = await buildSSHOptions(this.connectionConfig);
    if (this.isDisposed) {
      opts.sock?.destroy();
      throw new Error('连接已取消');
    }
    this.conn.connect(opts);
    const abort = new AbortController();
    this.conn.once('close', () => abort.abort());
    await once(this.conn, 'ready', { signal: abort.signal });
  }

  openShell(cols = 80, rows = 24): Promise<void> {
    return new Promise((resolve, reject) => {
      const closed = () => reject(new Error('远程主机已关闭连接'));
      this.conn.once('close', closed);
      this.conn.shell(
        { term: 'xterm-256color', cols, rows },
        { env: { LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' } },
        (err, stream) => {
          this.conn.off('close', closed);
          if (err) return reject(err);
          if (this.isDisposed) return closed();
          this.stream = stream;
          // Keep the channel paused until xterm has subscribed, including the login banner.
          for (const source of [stream, stream.stderr]) {
            source.pause();
            source.on('data', (data: Buffer) => this.emit('data', { sessionId: this.sessionId, data }));
            source.on('error', (error: Error) => this.finish(error));
          }
          stream.once('close', () => {
            this.stream = null;
            this.finish();
          });
          resolve();
        },
      );
    });
  }

  attach() {
    this.stream?.resume();
    this.stream?.stderr.resume();
  }

  write(data: string | Buffer): void {
    if (this.stream) {
      this.stream.write(data);
    }
  }

  resize(cols: number, rows: number): void {
    if (this.stream) {
      this.stream.setWindow(rows, cols, 0, 0);
    }
  }

  sftpSession(): Promise<SFTPWrapper> {
    this.sftp ??= new Promise<SFTPWrapper>((resolve, reject) => {
      this.conn.sftp((err, channel) => {
        if (err) return reject(err);
        channel.once('close', () => { this.sftp = null; });
        resolve(channel);
      });
    }).catch((err) => {
      this.sftp = null;
      throw err;
    });
    return this.sftp;
  }

  exec(command: string): Promise<{ stdout: string; stderr: string; code: number | null }> {
    return new Promise((resolve, reject) => {
      this.conn.exec(command, (err, stream) => {
        if (err) return reject(err);

        let stdout = '';
        let stderr = '';

        stream.on('data', (data: Buffer) => (stdout += data.toString()));
        stream.stderr.on('data', (data: Buffer) => (stderr += data.toString()));

        stream.on('close', (code: number | null) => {
          resolve({ stdout, stderr, code });
        });

        stream.on('error', reject);
      });
    });
  }

  disconnect(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.stream?.close();
    this.stream = null;
    this.sftp = null;
    this.conn.end();
  }
}
