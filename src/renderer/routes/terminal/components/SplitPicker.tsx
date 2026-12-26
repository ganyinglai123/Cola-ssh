import { useState } from 'react';
import { useAtomValue } from 'jotai';
import { userError } from '@shared/connection';
import { useSessionActions } from '../open-session';
import { currentSessionAtom, pendingAtom, splitAtom, terminalSessionsAtom } from '../../../stores/terminal-atoms';
import { connectionsAtom } from '../../../stores/connection-atoms';
import { Icon } from '../../../Icon';
import { Modal } from '../../../components/Modal';

export function SplitPicker({ close }: { close: () => void }) {
  const current = useAtomValue(currentSessionAtom);
  const sessions = useAtomValue(terminalSessionsAtom);
  const hosts = useAtomValue(connectionsAtom);
  const pending = useAtomValue(pendingAtom);
  const split = useAtomValue(splitAtom);
  const [axis, setAxis] = useState(split.axis);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { join, duplicate, open, local } = useSessionActions();
  if (!current) return null;
  const ids = split.ids.includes(current.id) ? split.ids : [current.id];
  const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const others = sessions.filter(s => !ids.includes(s.id) && match(s.name));
  const targets = hosts.filter(h => h.id !== current.connectionId && match(h.name + ' ' + h.host + ' ' + (h.group || '')));
  const choose = async (task: () => Promise<string>) => {
    setBusy(true);
    setError('');
    try { join(current.id, await task(), axis); close(); }
    catch (err) { setError(userError(err)); setBusy(false); }
  };
  return <Modal title={'分屏 · ' + current.name} close={close} busy={busy} className="split-picker">
    <div className="auth-options">
      <button aria-pressed={axis === 'columns'} onClick={() => setAxis('columns')}><Icon name="split"/>左右分屏</button>
      <button aria-pressed={axis === 'rows'} onClick={() => setAxis('rows')}><Icon name="rows"/>上下分屏</button>
    </div>
    <input type="search" placeholder="查找会话或主机" value={query} onChange={e => setQuery(e.target.value)}/>
    <div className="session-options">
      {others.length > 0 && <h3>使用已有会话</h3>}
      {others.map(s => <button disabled={busy} key={s.id} onClick={() => { join(current.id, s.id, axis); close(); }}>
        <Icon name={s.local ? 'local' : 'terminal'} /><span className="truncate">{s.name}</span>
      </button>)}
      <h3>打开新会话</h3>
      {!query && <button disabled={busy} onClick={() => choose(() => duplicate(current.id))}>
        <Icon name="copy"/>新开同一主机</button>}
      {!query && !current.local && <button disabled={busy} onClick={() => choose(local)}><Icon name="local"/>本地终端</button>}
      {targets.map(c => <button key={c.id} disabled={busy} onClick={() => choose(() => open(c, true))}>
        <Icon name="connections"/><span className="truncate">{c.name}</span><small>{c.group}</small>
      </button>)}
      {query && !targets.length && !others.length && <p className="muted p-2">没有匹配的主机</p>}
    </div>
    {busy && pending.length > 0 && <button className="btn mt-2" onClick={() => window.cola.sshDisconnect(pending.at(-1)!.id)}>取消连接</button>}
    {error && <p className="error" role="alert">{error}</p>}
  </Modal>;
}
