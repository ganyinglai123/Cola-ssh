import path from 'node:path';
import { stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { UploadEvent, UploadItem } from '../../../shared/types/upload';
import { SFTPService } from './sftp.service';
import { child, fileMessage } from './remote';

type Notify = (event: UploadEvent) => void;
type Task = { sessionId:string; item:UploadItem; file:string; notify:Notify; abort:AbortController };
const tasks = new Map<string,Task>();
const active = (item:UploadItem) => ['queued','uploading','downloading'].includes(item.status);
function event(task:Task) {
  task.notify({ sessionId:task.sessionId, items:[task.item], start:false });
}
export function cancelTransfer(id:string) {
  const task = tasks.get(id);
  if (!task || !active(task.item)) return;
  task.abort.abort();
  if (task.item.status === 'queued') { task.item.status='canceled'; event(task); }
}
export function releaseTransfers(sessionId?:string, finishedOnly = false) {
  for (const [id,t] of tasks) if ((!sessionId || t.sessionId === sessionId) && (!finishedOnly || !active(t.item))) {
    cancelTransfer(id);
    tasks.delete(id);
  }
}
async function execute(task: Task) {
  const {sessionId,item,file,abort} = task;
  if (abort.signal.aborted) return;
  item.status = item.direction === 'upload' ? 'uploading' : 'downloading';
  item.sent = item.speed = 0;
  item.error = undefined;
  event(task);
  const start = Date.now();
  let last = 0;
  const report = (bytes:number, total?:number) => {
    if (total !== undefined) item.total = total;
    item.sent = bytes;
    const now = Date.now();
    if (now-last < 100) return;
    item.speed = Math.round(1000*bytes/Math.max(150,now-start));
    last = now;
    event(task);
  };
  try {
    item.sent = item.direction === 'upload' ?
      await SFTPService.upload(sessionId,file,item.remotePath,abort.signal,report) :
      await SFTPService.download(sessionId,item.remotePath,file,abort.signal,report);
    item.total=item.sent;
    item.status='done';
  } catch (err) {
    item.status=abort.signal.aborted ? 'canceled' : 'failed';
    if (item.status === 'failed') item.error=fileMessage(err);
  }
  event(task);
}
export async function retryUpload(sessionId:string,id:string) {
  const task=tasks.get(id);
  if (!task || task.sessionId!==sessionId || active(task.item) || task.item.direction!=='upload' ||
    task.item.status==='done') throw new Error('任务已失效，请重新选择文件');
  task.abort=new AbortController();
  await execute(task);
}

export async function transferBatch(sessionId:string, target:string, files:string[], notify:Notify, download=false) {
  const batch:Task[] = await Promise.all(files.map(async file => {
    const name = download ? path.posix.basename(target) : path.basename(file);
    const info = download ? null : await stat(file).catch(() => null);
    return { sessionId, file, notify, abort:new AbortController(), item:{
      id:randomUUID(), name, remotePath:download ? target : child(target,name), direction:download ? 'download' : 'upload',
      total:info?.size || 0, sent:0, speed:0, status:'queued',
    } } as Task;
  }));
  for (const task of batch) tasks.set(task.item.id,task);
  notify({sessionId,items:batch.map(t=>t.item),start:true});
  for (const task of batch) await execute(task);
  return { failed:batch.filter(t => t.item.status==='failed').length, canceled:batch.filter(t => t.item.status==='canceled').length };
}
