import os from 'node:os';
import path from 'node:path';
import type { IPty } from 'node-pty';
import type { WebContents } from 'electron';

const active = new Map<string, LocalTerminal>();

function shellOptions() {
  const win = process.platform === 'win32';
  const shell = win ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    : process.env.SHELL || os.userInfo().shell || '/bin/sh';
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (/^(ELECTRON_|COLA_|VITE_|OPENAI_|ANTHROPIC_|NODE_OPTIONS$|NODE_INSPECT_RESUME_ON_START$)/i.test(name))
      delete env[name];
  }
  env.TERM = 'xterm-256color';
  env.TERM_PROGRAM = 'Cola-ssh';
  env.COLORTERM = 'truecolor';
  return { shell, args: win ? ['-NoLogo'] : ['-l'], env };
}

// Local sessions always launch the user's interactive shell at home. No command
// argument, executable or working directory can be provided by a renderer or import.
export class LocalTerminal {
  private unparsed = 0;
  private paused = true;
  private attached = false;
  private closed = false;
  private constructor(readonly id: string, private pty: IPty, owner: WebContents) {
    pty.pause();
    pty.onData(chunk => {
      if (owner.isDestroyed() || this.closed) return;
      const data = Buffer.from(chunk, 'utf8');
      this.unparsed += data.length;
      if (this.unparsed >= 512 * 1024 && !this.paused) {
        this.paused = true;
        pty.pause();
      }
      owner.send('ssh:data', { sessionId: id, data });
    });
    pty.onExit(({exitCode}) => {
      if (this.closed) return;
      this.closed = true;
      active.delete(id);
      if (!owner.isDestroyed()) owner.send('ssh:status', {
        sessionId: id, connectionId: 'local', status: 'disconnected',
        disconnectedAt: Date.now(), error: exitCode ? '本地终端已退出，状态码 ' + exitCode : undefined,
      });
    });
  }

  static async open(id: string, owner: WebContents) {
    if (!/^[\da-f-]{36}$/i.test(id) || active.has(id)) throw new Error('本地会话标识无效');
    try {
      const { default: pty } = await import('node-pty');
      if (owner.isDestroyed() || active.has(id)) throw new Error();
      const { shell, args, env } = shellOptions();
      const terminal = pty.spawn(shell, args, { name: 'xterm-256color', cols: 100, rows: 30, cwd: os.homedir(), env });
      active.set(id, new LocalTerminal(id, terminal, owner));
      return { sessionId: id, shell: path.basename(shell).replace(/\.exe$/i, '') };
    } catch {
      throw new Error('无法启动本地终端，请检查默认 Shell 和本机终端组件');
    }
  }

  static get(id: string) { return active.get(id); }
  static closeAll() { for (const terminal of active.values()) terminal.disconnect(); }
  attach() { this.attached = true; this.ack(0); }
  ack(bytes: number) {
    if (!Number.isSafeInteger(bytes) || bytes < 0 || this.closed) return;
    this.unparsed = Math.max(0, this.unparsed - bytes);
    if (this.paused && this.attached && this.unparsed < 96 * 1024) {
      this.paused = false;
      this.pty.resume();
    }
  }
  resize(cols: number, rows: number) {
    if (Number.isInteger(cols) && Number.isInteger(rows) && cols > 0 && rows > 0 && cols < 8192 && rows < 8192 && !this.closed) {
      try { this.pty.resize(cols, rows); } catch { /* terminal exited while resizing */ }
    }
  }
  write(data: string | Buffer) {
    if (!this.closed) this.pty.write(data);
  }
  disconnect() {
    if (this.closed) return;
    this.closed = true;
    active.delete(this.id);
    try { this.pty.kill(); } catch { /* already exited */ }
  }
}
