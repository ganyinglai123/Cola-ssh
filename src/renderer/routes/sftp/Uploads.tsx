import { useEffect, useRef, useState } from 'react';
import type { UploadItem } from '@shared/types/upload';
import { Icon } from '../../Icon';

const labels = { queued: '排队中', uploading: '上传中', done: '已完成', failed: '失败', downloading:'下载中', canceled:'已取消' };
function size(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  const unit = Math.min(3, Math.floor(Math.log2(bytes) / 10));
  return (bytes / 1024 ** unit).toFixed(1) + ' ' + ['B', 'KB', 'MB', 'GB'][unit];
}

export function Uploads({ id, locked, retry }: { id: string; locked:boolean; retry:(item:UploadItem) => void }) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [expanded, setExpanded] = useState(true);
  const list = useRef<HTMLUListElement>(null);
  const current = items.find(item => (item.status === 'uploading' || item.status === 'downloading'));

  useEffect(() => window.cola.onUploadProgress?.(event => {
    if (event.sessionId !== id) return;
    if (event.start) {
      setExpanded(true);
      setItems(prev => [...event.items, ...prev]);
    } else {
      const next = event.items[0];
      setItems(prev => prev.map(item => item.id === next.id ? next : item));
    }
  }), [id]);

  useEffect(() => {
    if (expanded && current) list.current?.querySelector('[data-state="uploading"]')?.scrollIntoView({ block: 'nearest' });
  }, [current?.id, expanded]);

  if (!items.length) return null;
  const done = items.filter(item => item.status === 'done').length;
  const failed = items.filter(item => item.status === 'failed').length;
  return <section className="uploads" aria-label="传输列表">
    <div className="upload-heading">
      <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <Icon name="upload" size={15} />传输列表
        <span className="muted">{done} / {items.length} 完成</span>
        {failed > 0 && <span className="error">{failed} 失败</span>}
        {!expanded && current && <span>{Math.min(99, Math.floor(current.sent * 100 / (current.total || 1)))}%</span>}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d={expanded ? 'M3 6l5 5 5-5' : 'M3 10l5-5 5 5'} />
        </svg>
      </button>
      <button className="muted" disabled={!items.some(i=>['done','failed','canceled'].includes(i.status))} onClick={() => { window.cola.clearTransfers(id); setItems(prev =>
        prev.filter(item => item.status === 'queued' || (item.status === 'uploading' || item.status === 'downloading'))); }}>清除已结束</button>
    </div>
    <ul hidden={!expanded} ref={list}>
      {items.map(item => {
        const percent = item.status === 'done' ? 100 : Math.min(99, Math.floor(item.sent * 100 / (item.total || 1)));
        return <li key={item.id} data-state={item.status}>
          <div className="flex items-center gap-3">
            <Icon name={item.direction} size={14}/>
            <span className="truncate mr-auto" title={item.remotePath}>{item.name}</span>
            <span className="muted shrink-0">{size(item.sent)} / {size(item.total)}</span>
            <span className="shrink-0">{labels[item.status]} {percent}%</span>
            {['queued','uploading','downloading'].includes(item.status) && <>
              {!!item.speed && <span className="transfer-speed">{size(item.speed)}/s</span>}
              <button title={'取消传输 '+item.name} onClick={() => window.cola.cancelTransfer(item.id)}><Icon name="close"/></button></>}
            {['failed','canceled'].includes(item.status) && <button className="text-warning" disabled={locked} onClick={() => retry(item)}>重试</button>}
          </div>
          <progress max={100} value={percent} aria-label={item.name + ' 传输进度'} />
          {item.error && <p className="error mt-1">{item.error}</p>}
        </li>;
      })}
    </ul>
  </section>;
}
