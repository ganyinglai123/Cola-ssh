import path from 'node:path';
import { stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { UploadEvent, UploadItem } from '../../../shared/types/upload';
import { SFTPService } from './sftp.service';

export async function uploadBatch(sessionId: string, folder: string, files: string[], notify: (event: UploadEvent) => void) {
  const items = await Promise.all(files.map(async (file): Promise<UploadItem> => {
    const name = path.basename(file);
    const info = await stat(file).catch(() => null);
    const valid = info?.isFile();
    return {
      id: randomUUID(), name, remotePath: path.posix.join(folder, name),
      total: info?.size ?? 0, sent: 0, status: valid ? 'queued' : 'failed',
      error: valid ? undefined : '本地文件不可读',
    };
  }));
  notify({ sessionId, items, start: true });
  for (const [index, item] of items.entries()) {
    if (item.status === 'failed') continue;
    const emit = () => notify({ sessionId, items: [item], start: false });
    item.status = 'uploading';
    emit();
    let lastUpdate = 0;
    try {
      item.sent = await SFTPService.upload(sessionId, files[index], item.remotePath, bytes => {
        item.sent = bytes;
        if (Date.now() - lastUpdate < 120) return;
        lastUpdate = Date.now();
        emit();
      });
      item.total = item.sent;
      item.status = 'done';
    } catch (err) {
      item.status = 'failed';
      const code = (err as NodeJS.ErrnoException).code;
      item.error = item.sent ? '传输中断，请检查远端不完整文件' :
        String(code) === '3' ? '没有写入权限' :
        String(code) === '4' ? '无法写入，请检查同名文件及可用空间' :
        '上传失败，请检查连接、文件和目录权限';
    }
    emit();
  }
  return { failed: items.filter(item => item.status === 'failed').length };
}
