import { useEffect, useState } from 'react';
import { useAtomValue } from 'jotai';
import type { Tunnel } from '@shared/types/tools';
import { endpointLabel, userError } from '@shared/connection';
import { Icon } from '../../../Icon';
import { currentSessionAtom, terminalSessionsAtom } from '../../../stores/terminal-atoms';
import { Modal } from '../../../components/Modal';

export function Tunnels({ close }: { close: () => void }) {
  const current = useAtomValue(currentSessionAtom);
  const sessions = useAtomValue(terminalSessionsAtom);
  const [list, setList] = useState<Tunnel[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [id, setId] = useState(current?.id || '');
  const connected = sessions.filter(s => !s.local && s.status === 'connected');
  const target = connected.find(s => s.id === id) ?? connected[0];

  async function update() {
    try { setList(await window.cola.listPortForwards()); }
    catch (e) { setError(userError(e)); }
  }
  useEffect(() => {
    update();
    const timer = window.setInterval(update, 2000);
    return () => window.clearInterval(timer);
  }, []);
  return <Modal title="本地端口转发" className="tunnels" close={close} busy={busy}>
    <p className="muted text-[13px] mb-4">仅监听本机 127.0.0.1。目标地址从所选 SSH 主机访问，断开会话时自动停止。</p>
    {target && <form onSubmit={async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      setBusy(true);
      setError('');
      try {
        await window.cola.startPortForward({
          sessionId: target.id, listenPort: Number(data.get('local')),
          destHost: String(data.get('host')), destPort: Number(data.get('port')),
        });
        await update();
      } catch (err) { setError(userError(err)); }
      finally { setBusy(false); }
    }}>
      <label>通过 SSH 会话
        <select className="field" value={target.id} onChange={e => setId(e.target.value)}>{connected.map(s =>
          <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </label>
      <div className="grid grid-cols-[120px_1fr_110px] gap-3">
        <label>本地端口<input name="local" type="number" min="1" max="65535" placeholder="自动分配"/></label>
        <label>目标地址<input name="host" required defaultValue="127.0.0.1" spellCheck="false"/></label>
        <label>目标端口<input name="port" type="number" required min="1" max="65535"/></label>
      </div>
      <div className="dialog-actions"><button className="btn primary" disabled={busy}><Icon name="play"/>启动转发</button></div>
    </form>}
    {!target && <p className="text-warning">暂无 SSH 会话，请先连接目标主机。</p>}
    {error && <p className="error my-2" role="alert">{error}</p>}
    <h3 className="mt-5 mb-2 font-medium">运行中 · {list.length}</h3>
    {list.map(t => <div className="tunnel-row" key={t.id}>
      <div className="flex-1 min-w-0">
        <code className="break-all">127.0.0.1:{t.listenPort} → {endpointLabel(t.destHost, t.destPort)}</code>
        <span className="block muted truncate">{sessions.find(s => s.id === t.sessionId)?.name} · {t.activeClients} 个客户端</span>
        {t.error && <span className="error">{t.error}</span>}
      </div>
      <button className="btn icon" title="复制本地地址" onClick={async () => {
        try { await navigator.clipboard.writeText('127.0.0.1:' + t.listenPort); setCopied(t.id); }
        catch { setError('无法写入剪贴板'); }
      }}><Icon name={copied === t.id ? 'check' : 'copy'}/></button>
      <button className="btn" onClick={async () => {
        try { await window.cola.stopPortForward(t.id); setError(''); await update(); }
        catch (err) { setError(userError(err)); }
      }}>停止转发</button>
    </div>)}
    {!list.length && <p className="muted text-[13px]">还没有运行中的转发。</p>}
  </Modal>;
}
