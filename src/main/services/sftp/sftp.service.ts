import path from 'node:path';
import { isUtf8 } from 'node:buffer';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHService } from '../ssh/ssh.service';
import type { SFTPFileInfo } from '../../../shared/types/ssh';

function channel(sessionId: string) {
  const session = SSHService.getInstance().getSession(sessionId);
  if (!session) throw new Error('SSH 会话已关闭');
  return session.sftpSession();
}

const maxTextSize = 2 * 1024 * 1024;

export class SFTPService {
  static async list(sessionId: string, remotePath: string) {
    const sftp = await channel(sessionId);
    const target = await new Promise<string>((resolve, reject) => {
      sftp.realpath(remotePath === '~' ? '.' : remotePath, (err, resolved) => err ? reject(err) : resolve(resolved));
    });
    const items = await new Promise<SFTPFileInfo[]>((resolve, reject) => {
      sftp.readdir(target, (err, list) => {
        if (err) return reject(err);
        resolve(list.filter(({ filename }) => filename && filename !== '.' && filename !== '..' && !filename.includes('/'))
          .map(({ filename, attrs }) => ({
            name: filename, path: path.posix.join(target, filename),
            isDir: attrs.isDirectory(), isFile: attrs.isFile(), isSymlink: attrs.isSymbolicLink(),
            size: attrs.size, modifyTime: attrs.mtime * 1000, accessTime: attrs.atime * 1000,
            mode: attrs.mode, uid: attrs.uid, gid: attrs.gid,
          })));
      });
    });
    return { cwd: target, items };
  }

  static async read(sessionId: string, remotePath: string) {
    const sftp = await channel(sessionId);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of sftp.createReadStream(remotePath)) {
      size += chunk.length;
      if (size > maxTextSize) throw new Error('文件超过 2 MB，请下载后查看');
      chunks.push(chunk);
    }
    const data = Buffer.concat(chunks);
    if (!isUtf8(data) || data.includes(0)) throw new Error('仅支持编辑 UTF-8 文本，请下载此文件查看');
    return data.toString('utf8');
  }

  static async write(sessionId: string, remotePath: string, content: string) {
    const sftp = await channel(sessionId);
    if (Buffer.byteLength(content) > maxTextSize) throw new Error('文本超过 2 MB，无法保存');
    await new Promise<void>((resolve, reject) => {
      sftp.writeFile(remotePath, Buffer.from(content), err => err ? reject(err) : resolve());
    });
    return { success: true };
  }

  static async delete(sessionId: string, remotePath: string, isDir = false) {
    const sftp = await channel(sessionId);
    await new Promise<void>((resolve, reject) => {
      const done = (err?: Error | null) => err ? reject(err) : resolve();
      if (isDir) sftp.rmdir(remotePath, done);
      else sftp.unlink(remotePath, done);
    });
    return { success: true };
  }

  static async mkdir(sessionId: string, remotePath: string) {
    const sftp = await channel(sessionId);
    await new Promise<void>((resolve, reject) => {
      sftp.mkdir(remotePath, { mode: 0o755 }, err => err ? reject(err) : resolve());
    });
    return { success: true };
  }

  static async rename(sessionId: string, oldPath: string, newPath: string) {
    const sftp = await channel(sessionId);
    await new Promise<void>((resolve, reject) => {
      sftp.rename(oldPath, newPath, err => err ? reject(err) : resolve());
    });
    return { success: true };
  }

  static async download(sessionId: string, remotePath: string, localPath: string) {
    const sftp = await channel(sessionId);
    await pipeline(sftp.createReadStream(remotePath), createWriteStream(localPath));
    return { success: true };
  }

  static async upload(sessionId: string, localPath: string, remotePath: string, report: (bytes: number) => void) {
    const sftp = await channel(sessionId);
    const handle = await new Promise<Buffer>((resolve, reject) => {
      sftp.open(remotePath, 'wx', (err, file) => err ? reject(err) : resolve(file));
    });
    let sent = 0;
    try {
      for await (const chunk of createReadStream(localPath)) {
        await new Promise<void>((resolve, reject) => {
          sftp.write(handle, chunk, 0, chunk.length, sent, err => err ? reject(err) : resolve());
        });
        // Count acknowledged remote writes, never bytes buffered locally.
        sent += chunk.length;
        report(sent);
      }
    } finally {
      await new Promise<void>((resolve, reject) => {
        sftp.close(handle, err => err ? reject(err) : resolve());
      });
    }
    return sent;
  }
}
