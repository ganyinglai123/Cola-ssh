import ssh2, { type ClientChannel, type SFTPWrapper } from 'ssh2';
import { EventEmitter, once } from 'node:events';
import type { WebContents } from 'electron';
import type { SSHConnectionConfig, SSHSessionStatus } from '../../../shared/types/ssh';
import { buildSSHOptions } from './ssh-auth';
import { SessionSecurity } from './security';
import { sample } from '../monitor/sample';

export function readable(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error);
  if (/ECONNREFUSED/.test(msg)) return '连接被拒绝，请检查端口和 SSH 服务状态';
  if (/ENOTFOUND|EAI_AGAIN/.test(msg)) return '无法解析主机名，请检查地址或 DNS';
  if (/ETIMEDOUT|timed out|timeout/i.test(msg)) return '连接超时，请检查网络、端口和防火墙';
  if (/ECONNRESET|EPIPE|socket closed/i.test(msg)) return '与服务器的连接已中断';
  if (/ENETUNREACH|EHOSTUNREACH/.test(msg)) return '无法到达目标主机，请检查网络或代理';
  if (/authentication methods failed/i.test(msg)) return '身份验证失败，请检查用户名、密码或密钥';
  if (/private key|passphrase/i.test(msg)) return '无法读取私钥，请检查私钥格式和口令';
  if (/host key verification/i.test(msg)) return '服务器指纹验证失败';
  return msg.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 320) || '连接已断开';
}

const highWater = 512 * 1024;
const lowWater = 96 * 1024;

export class SSHSession extends EventEmitter {
  readonly conn = new ssh2.Client();
  private stream: ClientChannel | null = null;
  private sftp: Promise<SFTPWrapper> | null = null;
  private readonly lifetime = new AbortController();
  private failure?: Error;
  private attached = false;
  private awaiting = 0;
  private paused = true;
  private connecting = true;

  get signal() { return this.lifetime.signal; }
  get ready() { return !!this.stream && !this.signal.aborted; }

  constructor(readonly sessionId: string, readonly connectionId: string) {
    super();
    this.conn.on('error', err => this.finish(err));
    this.conn.once('close', () => this.finish());
  }

  private finish(err?: Error) {
    if (this.signal.aborted) return;
    this.failure ??= err;
    this.disconnect();
    this.emit('status', {
      sessionId: this.sessionId, connectionId: this.connectionId,
      status: this.failure ? 'error' : 'disconnected',
      error: this.failure && readable(this.failure), disconnectedAt: Date.now(),
    } satisfies SSHSessionStatus);
  }

  async connect(config: SSHConnectionConfig, owner: WebContents): Promise<void> {
    const security = new SessionSecurity(owner, this.signal, config);
    const opts = await buildSSHOptions(config, security);
    if (this.signal.aborted) {
      opts.sock?.destroy();
      throw new Error('连接已取消');
    }
    const timeout = setTimeout(() => this.finish(new Error('连接服务器超时，请检查网络和端口')), 20000);
    // ssh2 interprets ANY return value as a synchronous decision, including promises.
    opts.hostVerifier = (key: Buffer, verify: (ok: boolean) => void) => {
      clearTimeout(timeout);
      void security.verify(key).then(
        () => { if (!this.signal.aborted) verify(true); },
        error => { if (!this.signal.aborted) { this.failure = error; verify(false); } },
      );
    };
    this.conn.on('keyboard-interactive', (_name, instructions, _lang, prompts, respond) => {
      const clean = (text: string) => text.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 300);
      void security.prompt('服务器请求交互验证。' + clean(instructions), prompts.map(p => ({
        label: clean(p.prompt) || '验证码', type: p.echo ? 'text' : 'password',
      }))).then(
        values => { if (!this.signal.aborted) respond(values); },
        error => this.finish(error),
      );
    });
    try {
      this.conn.connect(opts);
      await once(this.conn, 'ready', { signal: this.signal });
      this.connecting = false;
    } catch (error) {
      opts.sock?.destroy();
      throw this.failure || (this.signal.aborted ? new Error('连接已取消或服务器已关闭') : error);
    } finally {
      clearTimeout(timeout);
    }
  }

  openShell(cols = 100, rows = 30): Promise<void> {
    return new Promise((resolve, reject) => {
      const closed = () => reject(new Error('远程主机已关闭连接'));
      if (this.signal.aborted) return closed();
      const timer = setTimeout(() => this.finish(new Error('服务器未响应终端请求')), 20000);
      const cancel = () => { clearTimeout(timer); closed(); };
      this.signal.addEventListener('abort', cancel, { once: true });
      this.conn.shell(
        { term: 'xterm-256color', cols, rows },
        { env: { LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' } },
        (err, stream) => {
          clearTimeout(timer);
          this.signal.removeEventListener('abort', cancel);
          if (err) return reject(err);
          if (this.signal.aborted) return closed();
          this.stream = stream;
          // Keep the banner until xterm is listening. Limit unparsed data during large output.
          for (const source of [stream, stream.stderr]) {
            source.pause();
            source.on('data', (data: Buffer) => {
              this.awaiting += data.length;
              if (this.awaiting >= highWater && !this.paused) {
                stream.pause();
                stream.stderr.pause();
                this.paused = true;
              }
              this.emit('data', { sessionId: this.sessionId, data });
            });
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
    if (!this.ready) throw new Error('SSH 会话已关闭');
    this.attached = true;
    this.ack(0);
  }

  ack(bytes: number) {
    if (!Number.isSafeInteger(bytes) || bytes < 0) return;
    this.awaiting = Math.max(0, this.awaiting - bytes);
    if (this.attached && this.paused && this.awaiting < lowWater) {
      this.paused = false;
      this.stream?.resume();
      this.stream?.stderr.resume();
    }
  }

  write(data: string | Buffer) {
    if (this.stream?.writable) this.stream.write(data);
  }

  resize(cols: number, rows: number) {
    if (this.ready && Number.isInteger(cols) && Number.isInteger(rows) && cols > 0 && cols < 8192 && rows > 0 && rows < 8192)
      this.stream?.setWindow(rows, cols, 0, 0);
  }

  sftpSession(): Promise<SFTPWrapper> {
    if (!this.ready) return Promise.reject(new Error('SSH 会话已关闭'));
    this.sftp ??= new Promise<SFTPWrapper>((resolve, reject) => {
      this.conn.sftp((err, channel) => {
        if (err) return reject(err);
        channel.once('close', () => { this.sftp = null; });
        channel.on('error', () => { this.sftp = null; });
        resolve(channel);
      });
    }).catch(err => {
      this.sftp = null;
      throw err;
    });
    return this.sftp;
  }

  sample(): Promise<{ stdout: string; code: number | null }> {
    return new Promise((resolve, reject) => {
      if (!this.ready) return reject(new Error('SSH 会话已关闭'));
      let channel: ClientChannel | undefined;
      const timeout = setTimeout(() => {
        channel?.close();
        reject(new Error('读取系统指标超时'));
      }, 12000);
      this.conn.exec(sample, (err, stream) => {
        if (err) { clearTimeout(timeout); return reject(err); }
        channel = stream;
        let stdout = '';
        stream.on('data', (data: Buffer) => {
          if (stdout.length < 8192) stdout += data.toString();
          else stream.close();
        });
        stream.stderr.resume();
        stream.once('close', (code: number | null) => {
          clearTimeout(timeout);
          resolve({ stdout, code });
        });
        stream.on('error', reject);
      });
    });
  }

  disconnect() {
    if (this.signal.aborted) return;
    this.lifetime.abort();
    this.stream?.close();
    this.stream = null;
    this.sftp = null;
    if (this.connecting) this.conn.destroy();
    else this.conn.end();
  }
}
