import path from 'node:path';
import { isUtf8 } from 'node:buffer';
import { createReadStream } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { open, unlink, rename, lstat, link } from 'node:fs/promises';
import { close, create, existsFile, ensureFree, renameFresh, remove, write, FileError, child, absolute } from './remote';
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
    return { text:data.toString('utf8'), version:createHash('sha256').update(data).digest('hex') };
  }

  static async write(sessionId: string, remotePath: string, content: string, expected: string) {
    const sftp = await channel(sessionId);
    if (Buffer.byteLength(content) > maxTextSize) throw new Error('文本超过 2 MB，无法保存');
    await existsFile(sftp, remotePath);
    const latest = await this.read(sessionId, remotePath);
    if (!expected || latest.version !== expected) throw new Error('远端内容已变更，已保留本地草稿。请先复制草稿，再重新打开文件核对。');
    await new Promise<void>((resolve, reject) => {
      sftp.writeFile(remotePath, Buffer.from(content), err => err ? reject(err) : resolve());
    });
    return { version:createHash("sha256").update(content).digest("hex") };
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
    await renameFresh(sftp, absolute(oldPath), absolute(newPath));
    return { success: true };
  }

  static async download(sessionId: string, remotePath: string, localPath: string, signal: AbortSignal, report: (bytes:number,total:number) => void) {
    const sftp = await channel(sessionId);
    const meta = await existsFile(sftp,remotePath);
    const prior = await lstat(localPath).catch(err => { if (err.code !== 'ENOENT') throw err; return undefined; });
    if (prior && !prior.isFile()) throw new FileError('目标不是普通文件');
    const tmp = path.join(path.dirname(localPath),'.cola-' + randomUUID() + '.part');
    const file = await open(tmp,'wx',0o600);
    let sent = 0;
    try {
      try {
        report(0,meta.size);
        for await (const data of sftp.createReadStream(remotePath)) {
          signal.throwIfAborted();
          await file.writeFile(data);
          sent += data.length;
          report(sent,meta.size);
        }
        await file.sync();
      } finally { await file.close(); }
      const latest = await existsFile(sftp,remotePath);
      if (sent !== meta.size || latest.size !== meta.size || meta.mtime !== latest.mtime) throw new FileError('远程文件已变化，请重新下载');
      signal.throwIfAborted();
      if (prior) {
        const now = await lstat(localPath);
        if (now.ino !== prior.ino || now.ctimeMs !== prior.ctimeMs || !now.isFile()) throw new FileError('本地文件已变更，请重新选择位置');
        await rename(tmp,localPath);
      } else await link(tmp,localPath);
      return sent;
    } finally { await unlink(tmp).catch(() => {}); }
  }

  static async upload(sessionId: string, localPath: string, remotePath: string, signal: AbortSignal, report: (bytes: number) => void) {
    const sftp = await channel(sessionId);
    await ensureFree(sftp,remotePath);
    const original = await lstat(localPath);
    if (!original.isFile()) throw new FileError('仅支持普通文件');
    const tmp = child(path.posix.dirname(remotePath),'.cola-' + randomUUID() + '.part');
    const handle = await create(sftp,tmp);
    let sent = 0;
    try {
      try {
        for await (const chunk of createReadStream(localPath,{signal})) {
          signal.throwIfAborted();
          await write(sftp,handle,chunk,sent);
          sent += chunk.length;
          report(sent);
        }
      } finally { await close(sftp,handle); }
      const now = await lstat(localPath);
      if (sent !== original.size || now.ctimeMs !== original.ctimeMs || now.ino !== original.ino) throw new FileError('本地文件已变化，请重试');
      signal.throwIfAborted();
      await renameFresh(sftp,tmp,remotePath);
      return sent;
    } catch (err) {
      await remove(sftp,tmp).catch(() => {});
      throw err;
    }
  }
}
