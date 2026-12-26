import { uploading } from '../sftp/upload-state';
import { confirmAction } from '../../lib/confirm';
import { lazy, Suspense, useEffect } from 'react';
import { useAtom } from 'jotai';
import { terminalSessionsAtom } from '../../stores/terminal-atoms';
import { activeConnectionIdAtom } from '../../stores/connection-atoms';
import { cola } from '../../lib/api';
import { NewSession } from './components/NewSession';
import { connectionOf } from './open-session';
import { RemoteStatus } from '../monitor/page';
import { Icon } from '../../Icon';
import type { SSHSessionStatus } from '@shared/types/ssh';

const TerminalView = lazy(() => import('./components/TerminalView'));

function goToConnections() {
  window.dispatchEvent(new CustomEvent('cola:navigate', { detail: 'connections' }));
}

export function NoSession({ files = false }) {
  return <div className="empty">
    <Icon name={files ? 'sftp' : 'terminal'} size={36} />
    <h1>{files ? '尚未连接到远程目录' : '暂无终端会话'}</h1>
    <p>连接一台主机后，就可以{files ? '浏览和编辑远程文件' : '在这里运行命令'}。</p>
    <div className="actions"><button className="btn" onClick={goToConnections}>前往连接中心</button></div>
  </div>;
}

export function TerminalPage({ visible }: { visible: boolean }) {
  const [sessions, setSessions] = useAtom(terminalSessionsAtom);
  const [active, setActive] = useAtom(activeConnectionIdAtom);

  useEffect(() => cola.onStatus((event: SSHSessionStatus) => {
    const status = event.status;
    if (status === 'error' || status === 'disconnected') {
      setSessions(prev => prev.map(s => s.id === event.sessionId ? { ...s, status, error: event.error } : s));
    }
  }), [setSessions]);

  if (!sessions.length) return <NoSession />;
  const current = sessions.find(s => s.id === active);
  const close = async (id: string) => {
    const session = sessions.find(s => s.id === id)!;
    const warning = [
      session.dirty && '未保存的文件修改会丢失。',
      uploading.has(id) && '上传会中断，远端可能留下不完整文件。',
    ].filter(Boolean).join('');
    if ((warning || session.status === 'connected') && !await confirmAction({
      title: '关闭终端会话？',
      message: `将断开「${session.name}」的 SSH 连接。`,
      action: '关闭会话', warning,
    })) return;
    try {
      await cola.disconnect(id);
    } catch (err) {
      if (!(err instanceof Error && err.message.endsWith('连接已关闭'))) {
        await confirmAction({ title: '关闭会话失败', message: '请检查连接状态后重试。' });
        return;
      }
    }
    setSessions(prev => prev.filter(s => s.id !== id));
    if (active === id) setActive(sessions.find(s => s.id !== id)?.id ?? null);
  };

  return <div className="flex flex-col h-full">
    <div className="session-bar">
      {sessions.map(s => <div key={s.id} className={s.id === active ? 'current' : ''}>
        <button className="flex items-center gap-2 min-w-0 pl-3" onClick={() => setActive(s.id)} title={s.host}>
          <span className={s.status === 'connected' ? 'dot online' : 'dot'} />
          <span className="truncate">{s.name}</span>
        </button>
        <button className="btn icon" onClick={() => close(s.id)} aria-label={`关闭 ${s.name}`}><Icon name="close" size={14} /></button>
      </div>)}
      <NewSession currentId={current && connectionOf(current)} />
    </div>
    {sessions.map(s => <div className="flex-1 min-h-0" hidden={active !== s.id} key={s.id}>
      <div className="flex flex-col h-full">
        {s.status !== 'connected' && <div className="flex items-center gap-4 px-4 py-2">
          <span className="error">{s.error || '会话已断开'}</span>
          <button className="btn" onClick={goToConnections}>返回连接中心</button>
        </div>}
        <Suspense fallback={<div className="p-4 muted">正在打开终端…</div>}>
          <TerminalView id={s.id} connected={s.status === 'connected'} />
        </Suspense>
        <RemoteStatus id={s.id} host={s.host} active={visible && active === s.id} connected={s.status === 'connected'} />
      </div>
    </div>)}
  </div>;
}
