import { confirmAction } from '../../../lib/confirm';
import { useState } from 'react';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import { Icon } from '../../../Icon';

interface Props {
  connection: SSHConnectionConfig;
  online: boolean;
  busy: boolean;
  connecting: boolean;
  favorite: boolean;
  masked: boolean;
  onFavorite: () => void;
  onConnect: () => void;
  onDelete: () => void;
  onEdit: () => void;
}

export function ConnectionCard({ connection, online, busy, connecting, favorite, masked, onFavorite, onConnect, onDelete, onEdit }: Props) {
  const { name, username, host, port, authMethod, color } = connection;
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(host);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { await confirmAction({ title: '复制失败', icon: 'copy', message: '无法写入剪贴板，请手动复制地址。' }); }
  }

  return <li className="host-row">
    <button className="btn icon star" aria-pressed={favorite} onClick={onFavorite} title={favorite ? '取消收藏' : '加入收藏'} aria-label={`收藏 ${name}`}><Icon name="star" /></button>
    <button className="host-main" disabled={busy} onClick={onConnect} title={name}>
      <span className={online ? 'dot online' : 'dot'} style={!online && color ? { backgroundColor: color } : undefined} />
      <span className="truncate">{name}</span>
    </button>
    <div className="address">
      <span className="truncate" title={masked ? undefined : host}>{masked ? '••••••••' : host}</span>
      <button className="btn icon" title="复制地址" aria-label={`复制地址 ${name}`} onClick={copy}>
        <Icon name={copied ? 'check' : 'copy'} size={14} />
      </button>
      {copied && <span role="status">已复制</span>}
    </div>
    <span className="truncate muted" title={masked ? undefined : username}>{masked ? '••••' : username}</span>
    <span className="port muted">{port}</span>
    <span className="auth-column muted">{({ password: '密码', key: '私钥', agent: 'Agent' })[authMethod]}</span>
    <div className="flex items-center gap-1">
      <button className={online ? 'btn resume' : 'btn'} onClick={onConnect} disabled={busy}>
        {connecting ? '连接中…' : online ? '进入终端' : '连接'}
      </button>
      <button className="btn icon" aria-label={`编辑 ${name}`} title="编辑连接" onClick={onEdit} disabled={busy}><Icon name="edit" /></button>
      <button className="btn icon danger" aria-label={`删除 ${name}`} title="删除连接" onClick={onDelete} disabled={busy}><Icon name="trash" /></button>
    </div>
  </li>;
}
