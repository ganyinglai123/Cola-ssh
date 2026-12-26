import { useEffect, useRef, useState } from 'react';
import { useAtomValue } from 'jotai';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import { connectionsAtom } from '../../../stores/connection-atoms';
import { Icon } from '../../../Icon';
import { pendingAtom } from '../../../stores/terminal-atoms';
import { maskAtom, useSessionActions } from '../open-session';

export function NewSession({ currentId }: { currentId?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const hosts = useAtomValue(connectionsAtom);
  const masked = useAtomValue(maskAtom);
  const { open, local } = useSessionActions();
  const pending = useAtomValue(pendingAtom);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const filtered = hosts.filter(h => [h.name, h.host, h.username, h.group].some(
    text => text?.toLowerCase().includes(query.trim().toLowerCase())
  )).sort((a, b) => Number(b.id === currentId) - Number(a.id === currentId));

  async function launch(config: SSHConnectionConfig) {
    if (busy) return;
    setError('');
    setBusy(config.id);
    try {
      await open(config, true);
      dialog.current?.close();
    } catch (err) {
      setError('无法连接，' + (err as Error).message);
    } finally { setBusy(''); }
  }

  useEffect(() => {
    const handler = () => dialog.current?.previousElementSibling?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    window.addEventListener('cola:new-session', handler);
    return () => window.removeEventListener('cola:new-session', handler);
  }, []);

  return <>
    <button className="btn icon" aria-label="新建会话" title="新建会话" onClick={event => {
      setQuery('');
      setError('');
      const rect = event.currentTarget.getBoundingClientRect();
      dialog.current!.style.left = Math.min(rect.left, window.innerWidth - 350) + 'px';
      dialog.current!.style.top = rect.bottom + 5 + 'px';
      dialog.current!.showModal();
    }}><Icon name="plus" size={19} /></button>
    <dialog className="new-session" ref={dialog} aria-label="新建会话"
      onCancel={e => { if (busy) e.preventDefault(); }}
      onClick={e => { if (!busy && e.target === dialog.current) dialog.current.close(); }}>
      <div>
        <label className="search"><Icon name="search" /><input type="search" placeholder="搜索主机并新开终端"
          aria-label="搜索主机" value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && filtered.length) launch(filtered[0]); }} /></label>
        <div className="session-options">
          {filtered.map(host => <button key={host.id} disabled={!!busy} onClick={() => launch(host)}>
            <Icon name="terminal" />
            <span className="min-w-0"><strong className="block truncate">{host.name}</strong>
              {!masked && <span className="block truncate muted text-xs">{host.username}@{host.host}:{host.port}</span>}
            </span>
            {busy === host.id ? <small>连接中…</small> : host.id === currentId && <small>新开同主机会话</small>}
          </button>)}
          {!filtered.length && <p className="muted p-3">没有匹配的主机</p>}
        </div>
        {busy && pending.length > 0 && <button className="danger-text" onClick={() => window.cola.sshDisconnect(pending.at(-1)!.id)}>取消连接</button>}
        <button disabled={!!busy} onClick={async () => {
          try { await local(); dialog.current?.close(); } catch (err) { setError((err as Error).message); }
        }}><Icon name="local"/>本地终端</button>
        {error && <p role="alert" className="error p-2">{error}</p>}
        <button className="add-host" disabled={!!busy} onClick={() => {
          dialog.current?.close();
          window.dispatchEvent(new Event('cola:new-connection'));
        }}><Icon name="plus" />新建 SSH 连接</button>
      </div>
    </dialog>
  </>;
}
