import { useRef, useState } from 'react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { userError } from '@shared/connection';
import { connectionsAtom } from '../../../stores/connection-atoms';
import { currentSessionAtom, pendingAtom, savedLayoutsAtom, splitAtom, terminalSessionsAtom, type SessionLayout } from '../../../stores/terminal-atoms';
import { useSessionActions } from '../open-session';
import { Modal } from '../../../components/Modal';
import { Icon } from '../../../Icon';
import { confirmAction } from '../../../lib/confirm';

export function Layouts({ close }: {close: () => void}) {
  const [layouts, setLayouts] = useAtom(savedLayoutsAtom);
  const sessions = useAtomValue(terminalSessionsAtom);
  const current = useAtomValue(currentSessionAtom);
  const hosts = useAtomValue(connectionsAtom);
  const pending = useAtomValue(pendingAtom);
  const [split, setSplit] = useAtom(splitAtom);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const stopped = useRef(false);
  const { local, open, focus, patch } = useSessionActions();

  function save() {
    if (!name.trim()) return;
    const { ids, ...options } = split;
    const layout: SessionLayout = {
      id: crypto.randomUUID(), name: name.trim(),
      items: sessions.map(s => ({
        connectionId:s.connectionId, local: !!s.local, title: s.name, revision:s.target?.revision,
      })),
      selected: sessions.findIndex(s => current?.id === s.id),
      split: { ...options, positions: ids.map(id => sessions.findIndex(s => s.id === id)) },
    };
    setLayouts(prev => [layout, ...prev]);
    setName('');
    setError('');
  }
  async function restore(layout: SessionLayout) {
    if (busy) return;
    const opening = layout.items.map(item => item.local ? '本机' :
      hosts.find(c => c.id === item.connectionId && item.revision === c.revision)?.name || '不可用');
    if (!await confirmAction({ title: '打开工作区布局？', message: '将新开以下会话，保留现有标签。' + opening.join('、'),
      icon:'terminal', action:'打开布局' })) return;
    stopped.current = false;
    const opened: string[] = [];
    const warnings: string[] = [];
    for (const [index,item] of layout.items.entries()) {
      if (stopped.current) break;
      setBusy('正在打开 ' + (index + 1) + ' / ' + layout.items.length);
      const config = hosts.find(c => c.id === item.connectionId && item.revision === c.revision);
      if (!config && !item.local) { warnings.push(item.title + ' 已修改或删除，已跳过'); continue; }
      try {
        const id = item.local ? await local() : await open(config!,true);
        opened[index] = id;
        if (!sessions.some(s => s.name === item.title)) patch(id, {name: item.title});
      } catch (e) { warnings.push(item.title + ' · ' + userError(e)); }
    }
    setBusy('');
    const { positions, ...options } = layout.split;
    const ids = positions.map(i => opened[i]).filter(Boolean).slice(0,4);
    if (ids.length > 1) setSplit({ ...options, ids });
    const next = opened[layout.selected] || opened.find(Boolean);
    if (next) focus(next);
    if (warnings.length) setError(warnings.join('。'));
    else close();
  }
  return <Modal title="工作区布局" close={close} busy={!!busy} className="layouts-modal">
    <p className="text-[13px] muted mb-4 leading-relaxed">保存标签名称、主机引用和分屏比例。下次可一键重开，终端输出和未保存的文件内容不会保存在布局里。</p>
    {!!sessions.length && <form className="!flex items-center" onSubmit={e => { e.preventDefault(); save(); }}>
      <input className="!mt-0" placeholder="布局名称" aria-label="布局名称" maxLength={60} value={name} onChange={e => setName(e.target.value)}/>
      <button disabled={!!busy || !name.trim()} className="btn primary"><Icon name="save"/>保存当前布局</button>
    </form>}
    {busy && <div className="my-3 flex justify-between items-center">
      {busy}
      <button className="btn" onClick={() => {
        stopped.current = true;
        const latest = pending.at(-1);
        if (latest) window.cola.sshDisconnect(latest.id);
      }}>停止打开</button>
    </div>}
    {error && <p className="error my-3" role="alert">{error}</p>}
    <h3 className="mt-4 mb-2 text-[13px] muted">已保存的布局 · {layouts.length}</h3>
    {layouts.map(l => <div key={l.id} className="tunnel-row">
      <Icon name="grid" size={18}/>
      <div className="flex-1 min-w-0">
        <strong className="block truncate">{l.name}</strong>
        <p className="muted truncate" title={l.items.map(i => i.title).join(' · ')}>{l.items.map(i => i.title).join(' · ')}</p>
      </div>
      <button className="btn" disabled={!!busy} onClick={() => restore(l)}>打开</button>
      <button className="btn icon danger" disabled={!!busy} title="删除布局" onClick={async () => {
        if (await confirmAction({ title:'删除布局？', message:'已打开的会话不受影响。', icon:'trash', action:'删除布局' }))
          setLayouts(prev => prev.filter(item => item.id !== l.id));
      }}><Icon name="trash"/></button>
    </div>)}
    {!sessions.length && !layouts.length && <p className="muted">打开一个终端后即可保存布局。</p>}
  </Modal>;
}
