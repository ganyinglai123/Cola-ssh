import path from 'node:path';
import type { SFTPWrapper, Stats } from 'ssh2';
import { SSHService } from '../ssh/ssh.service';

export async function channel(sessionId: string) {
  const session = SSHService.getInstance().getSession(sessionId);
  if (!session?.ready) throw new Error('SSH 会话已关闭');
  return session.sftpSession();
}
export const posix = path.posix;
export class FileError extends Error {}
export class Conflict extends FileError { constructor() { super('目标已存在，不会覆盖同名文件'); } }
export function absolute(name: string, allowRoot = false) {
  if (typeof name !== 'string' || name.length > 8192 || name.includes('\0') || !posix.isAbsolute(name)
    || (!allowRoot && posix.resolve(name) === '/') || name.split('/').some(p => p === '..' || p === '.'))
    throw new FileError('远程路径无效');
  return posix.normalize(name);
}
export function child(folder: string, name: string) {
  if (!name || name === '.' || name === '..' || name.includes('/') || /[\p{Cc}\p{Cf}]/u.test(name))
    throw new FileError('文件名无效');
  return posix.join(absolute(folder,true),name);
}
type Done = (error?: Error | null) => void;
export function op(run: (done: Done) => void) {
  return new Promise<void>((resolve,reject) => run(error => error ? reject(error) : resolve()));
}
export function info(sftp: SFTPWrapper, file: string) {
  return new Promise<Stats | undefined>((resolve,reject) => {
    sftp.lstat(absolute(file), (err,stats) => {
      if (!err) return resolve(stats);
      if (Number((err as NodeJS.ErrnoException).code) === 2) return resolve(undefined);
      reject(err);
    });
  });
}
export async function existsFile(sftp: SFTPWrapper, file: string) {
  const stats = await info(sftp,file);
  if (!stats) throw new FileError('远程文件已不存在，请刷新目录');
  if (!stats.isFile()) throw new FileError('仅支持普通文件，无法操作目录、设备或符号链接');
  return stats;
}
export async function ensureFree(sftp: SFTPWrapper, file: string) {
  if (await info(sftp,file)) throw new Conflict();
}
export const rename = (sftp: SFTPWrapper, from: string, to: string) => op(done => sftp.rename(from,to,done));
export const remove = (sftp: SFTPWrapper, file: string) => op(done => sftp.unlink(file,done));
export const close = (sftp: SFTPWrapper, handle: Buffer) => op(done => sftp.close(handle,done));
export const create = (sftp: SFTPWrapper, file: string) => new Promise<Buffer>((resolve,reject) => {
  sftp.open(file,'wx',0o600,(err,h) => err ? reject(err) : resolve(h));
});
export const write = (sftp: SFTPWrapper, handle: Buffer, data: Buffer, offset: number) =>
  op(done => sftp.write(handle,data,0,data.length,offset,done));
export async function renameFresh(sftp: SFTPWrapper, source: string, dest: string) {
  await ensureFree(sftp,dest);
  try { await rename(sftp,source,dest); }
  catch (error) {
    if (await info(sftp,dest)) throw new Conflict();
    throw error;
  }
}
export function fileMessage(error: unknown) {
  if (error instanceof FileError) return error.message;
  const code = (error as NodeJS.ErrnoException)?.code;
  if (Number(code) === 2 || code === 'ENOENT') return '文件或目录不存在，请刷新后重试';
  if (Number(code) === 3 || code === 'EACCES' || code === 'EPERM') return '没有读写权限';
  if (code === 'EEXIST') return '已存在同名文件';
  if (code === 'ENOSPC') return '磁盘可用空间不足';
  if (Number(code) === 4) return '操作失败，请检查目录权限、同名文件和磁盘空间';
  if (Number(code) === 8) return '该服务器不支持此操作';
  return '文件操作未完成，请检查连接和文件权限';
}
