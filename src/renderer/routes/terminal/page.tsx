import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useAtom, useAtomValue, useStore } from 'jotai';
import {
  autoReconnectAtom, currentSessionAtom, dockAtom, full, splitAtom, terminalSessionsAtom, toolAtom,
  type TerminalSession,
} from '../../stores/terminal-atoms';
import { activeConnectionIdAtom, connectionsAtom } from '../../stores/connection-atoms';
import { cola } from '../../lib/api';
import { NewSession } from './components/NewSession';
import { SplitPicker } from './components/SplitPicker';
import { maskAtom, navigate, terminalEvent, useSessionActions } from './open-session';
import { RemoteStatus } from '../monitor/page';
import { Icon } from '../../Icon';
import { Modal } from '../../components/Modal';
import { ResizeHandle } from '../../components/ResizeHandle';
import { confirmAction } from '../../lib/confirm';
import { userError } from '@shared/connection';
import type { SSHSessionStatus } from '@shared/types/ssh';

const TerminalView = lazy(() => import('./components/TerminalView'));

async function run(task: () => Promise<unknown>) {
  try { await task(); } catch (err) { await confirmAction({ title: '无法打开终端', message: userError(err) }); }
}

export function NoSession({ files = false }) {
  const { local } = useSessionActions();
  return <div className="empty">
    <Icon name={files ? 'sftp' : 'terminal'} size={36} />
    <h1>{files ? '尚未连接到远程目录' : '暂无终端会话'}</h1>
    <p>{files ? '连接一台主机后，就可以浏览和编辑远程文件。' : '从本机 Shell 开始，或连接一台远程主机。'}</p>
    <div className="actions">
      {!files && <button className="btn" onClick={() => run(local)}><Icon name="local"/>本地终端</button>}
      <button className="btn primary" onClick={() => navigate('connections')}>前往连接中心</button>
    </div>
  </div>;
}

function DisconnectBar({ session }: { session: TerminalSession }) {
  const { id, status, error, local } = session;
  const { reconnect } = useSessionActions();
  const hosts = useAtomValue(connectionsAtom);
  const exists = local || hosts.some(h => h.id === session.connectionId);
  return <div className="disconnect-bar">
    <span className="truncate" title={error}>{status === 'connecting' ? '正在重新连接…' : error || (local ? '本地终端已退出' : '会话已断开')}</span>
    {status === 'connecting' ? <button className="btn" onClick={() => cola.disconnect(id)}>取消连接</button> :
      exists ? <button className="btn" onClick={() => reconnect(id)}><Icon name="refresh" size={14}/>{local ? '重新打开' : '重新连接'}</button> :
        <button className="btn" onClick={() => navigate('connections')}>返回连接中心</button>}
  </div>;
}

function useSessionStatus() {
  const store = useStore();
  const { patch, reconnect } = useSessionActions();
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    const timeouts = timers.current;
    const delays = [2500, 6000, 15000];
    function retry(id: string, generation: number, attempt = 0) {
      const valid = () => {
        const s = store.get(terminalSessionsAtom).find(item => item.id === id);
        const host = store.get(connectionsAtom).find(c => c.id === s?.connectionId);
        return store.get(autoReconnectAtom) && s && !s.local && s.generation === generation && s.status === 'error'
          && host && host.revision === s.target?.revision && !host.proxy?.username &&
          (host.authMethod === 'agent' || host.saved?.password || host.saved?.privateKey) &&
          !/指纹|身份验证|取消|口令|密钥|钥匙串/.test(s.error || '');
      };
      if (attempt >= delays.length || !valid()) return;
      const timer = window.setTimeout(async () => {
        timeouts.delete(id);
        if (!valid()) return;
        if (!await reconnect(id, undefined, true)) retry(id, generation, attempt + 1);
      }, delays[attempt]);
      timeouts.set(id, timer);
    }
    const off = cola.onStatus(({ sessionId: id, status, error }: SSHSessionStatus) => {
      const session = store.get(terminalSessionsAtom).find(s => s.id === id);
      if (session?.status !== 'connected' || (status !== 'error' && status !== 'disconnected')) return;
      patch(id, { status, error });
      clearTimeout(timeouts.get(id));
      if (status === 'error') retry(id, session.generation);
    });
    return () => { off(); timeouts.forEach(t => clearTimeout(t)); timeouts.clear(); };
  }, [store]);
}

export function TerminalPage({ visible }: { visible: boolean }) {
  const [sessions, setSessions] = useAtom(terminalSessionsAtom);
  const [active, setActive] = useAtom(activeConnectionIdAtom);
  const [split, setSplit] = useAtom(splitAtom);
  const [tool, setTool] = useAtom(toolAtom);
  const [dock, setDock] = useAtom(dockAtom);
  const current = useAtomValue(currentSessionAtom);
  const masked = useAtomValue(maskAtom);
  const actions = useSessionActions();
  const [renaming, setRenaming] = useState<TerminalSession>();
  const [context, setContext] = useState<{ session: TerminalSession; x: number; y: number }>();
  const menu = useRef<HTMLDialogElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const group = active && split.ids.includes(active) ? split.ids : [];
  const joined = group.length > 1;
  const columns = joined && (split.axis === 'columns' || group.length > 2);
  const rows = joined && (split.axis === 'rows' || group.length > 2);
  const store = useStore();
  useSessionStatus();

  useEffect(() => {
    if (visible && active) bar.current?.querySelector('.current')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [active, visible, sessions.length]);
  useEffect(() => {
    if (context) menu.current?.showModal();
  }, [context]);
  useEffect(() => {
    const rename = () => setRenaming(store.get(currentSessionAtom));
    window.addEventListener('cola:rename-session', rename);
    return () => window.removeEventListener('cola:rename-session', rename);
  }, [store]);

  if (!sessions.length || !current) return <NoSession />;
  const showMenu = (session: TerminalSession, x: number, y: number) => setContext({
    session, x: Math.min(x, innerWidth - 228), y: Math.min(y, innerHeight - 396),
  });
  const gridStyle: CSSProperties = {
    gridTemplateColumns: columns ? split.ratio + 'fr 5px ' + (1-split.ratio) + 'fr' : 'minmax(0,1fr)',
    gridTemplateRows: rows ? split.rowRatio + 'fr 5px ' + (1-split.rowRatio) + 'fr' : 'minmax(0,1fr)',
  };

  return <div className="terminal-page">
    <div className="terminal-header">
      <div className="session-bar" ref={bar} onWheel={e => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
      }}>
        {sessions.map(s => <div key={s.id} className={s.id === active ? 'current' : group.includes(s.id) ? 'paired' : ''}
          draggable onDragStart={e => { e.dataTransfer.setData('application/cola-session', s.id); e.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={e => { if (e.dataTransfer.types.includes('application/cola-session')) e.preventDefault(); }}
          onDrop={e => {
            e.preventDefault();
            const from = e.dataTransfer.getData('application/cola-session');
            const index = sessions.findIndex(x => x.id === s.id);
            const moved = sessions.find(x => x.id === from);
            if (!moved || from === s.id) return;
            const next = sessions.filter(x => x.id !== from);
            next.splice(index, 0, moved);
            setSessions(next);
          }}
          onContextMenu={e => { e.preventDefault(); showMenu(s, e.clientX, e.clientY); }}
          onAuxClick={e => { if (e.button === 1) actions.close(s.id); }}>
          <button className="flex items-center gap-2 min-w-0 pl-3" onClick={() => actions.focus(s.id)}
            onDoubleClick={() => setRenaming(s)} title={s.local || masked ? s.name : s.host}>
            {s.local ? <Icon name="local" size={15}/> : <span className={s.status === 'connected' ? 'dot online' : 'dot'} />}
            <span className="truncate">{s.name}</span>
            {s.dirty && <span className="dirty-mark" title="有未保存的文件"/>}
          </button>
          <button className="btn icon" onClick={() => actions.close(s.id)} aria-label={'关闭 ' + s.name}><Icon name="close" size={14}/></button>
        </div>)}
        <NewSession currentId={current.connectionId} />
      </div>
      <div className="terminal-actions">
        <button className="btn icon" title="搜索终端" onClick={() => terminalEvent(current.id, 'find')}><Icon name="search"/></button>
        <button className="btn icon" title="分屏" aria-pressed={joined} onClick={() => setTool('split')}><Icon name="split"/></button>
        {joined && <button className="btn icon" title="结束分屏" onClick={() => setSplit(full)}><Icon name="expand"/></button>}
        {!current.local && <button className="btn icon" title="侧边文件" aria-pressed={dock} onClick={() => setDock(!dock)}><Icon name="sftp"/></button>}
        <button className="btn icon" title="命令库" onClick={() => setTool('snippets')}><Icon name="snippet" size={18}/></button>
        <button className="btn icon" title="会话操作" onClick={e => {
          const rect = e.currentTarget.getBoundingClientRect();
          showMenu(current, rect.right - 208, rect.bottom + 4);
        }}><Icon name="more" size={18}/></button>
      </div>
    </div>
    <div className="terminal-grid" data-count={group.length} data-axis={split.axis} style={gridStyle}>
      {sessions.map(s => {
        const index = group.indexOf(s.id);
        const shown = joined ? index >= 0 : active === s.id;
        const third = group.length === 3;
        const spanRow = third && index === 0 && split.axis === 'columns';
        const spanCol = third && index === 0 && split.axis === 'rows';
        const right = columns && (spanRow ? false : third && split.axis === 'columns' ? index > 0 :
          third && split.axis === 'rows' ? index === 2 : index % 2 !== 0);
        const lower = rows && (third && split.axis === 'rows' ? index > 0 : columns ? index > 1 : index === 1);
        return <div key={s.id} className={'terminal-pane' + (joined && active === s.id ? ' focused' : '')}
          style={{ gridColumn: spanCol ? '1 / 4' : right ? 3 : 1, gridRow: spanRow ? '1 / 4' : lower ? 3 : 1 }}
          hidden={!shown} onPointerDownCapture={() => { if (active !== s.id) setActive(s.id); }}
          onFocusCapture={() => { if (shown && active !== s.id) setActive(s.id); }}>
          {joined && shown && <div className="pane-title">
            <Icon name={s.local ? 'local' : 'terminal'} size={15}/><span className="truncate">{s.name}</span>
            <button title="单独显示此会话" onClick={() => { setSplit(full); actions.focus(s.id); }}><Icon name="expand" size={14}/></button>
          </div>}
          {s.status !== 'connected' && <DisconnectBar session={s}/>}
          <Suspense fallback={<div className="p-4 muted">正在打开终端…</div>}>
            <TerminalView session={s} active={active === s.id} visible={visible && shown}/>
          </Suspense>
        </div>;
      })}
      {columns && <ResizeHandle vertical value={split.ratio} change={ratio => setSplit({ ...split, ratio })} label="调整分屏宽度"/>}
      {rows && <ResizeHandle vertical={false} value={split.rowRatio} change={rowRatio => setSplit({ ...split, rowRatio })} label="调整分屏高度"/>}
    </div>
    {sessions.filter(s => !s.local).map(s => <div key={s.id} hidden={s.id !== active}>
      <RemoteStatus id={s.id} host={masked ? s.name : s.target?.username + '@' + s.host}
        active={visible && active === s.id} connected={s.status === 'connected'}/>
    </div>)}
    {current.local && <footer className="remote-status"><Icon name="local"/>本地终端 · {current.host}</footer>}
    {tool === 'split' && <SplitPicker close={() => setTool(null)} />}
    {renaming && <Modal title="重命名会话" close={() => setRenaming(undefined)}>
      <form onSubmit={e => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get('title') || '').trim();
        if (name) { actions.patch(renaming.id, { name }); setRenaming(undefined); }
      }}>
        <label>标签名称<input name="title" defaultValue={renaming.name} required maxLength={100} onFocus={e => e.target.select()}/></label>
        <div className="dialog-actions"><button className="btn primary">保存名称</button></div>
      </form>
    </Modal>}
    {context && <dialog ref={menu} className="context-menu" aria-label="会话菜单" style={{ left: context.x, top: context.y }}
      onCancel={() => setContext(undefined)} onClick={() => setContext(undefined)}>
      <button onClick={() => run(() => actions.duplicate(context.session.id))}><Icon name="copy"/>复制会话</button>
      <button onClick={() => setRenaming(context.session)}><Icon name="edit"/>重命名会话</button>
      <button onClick={() => { actions.focus(context.session.id); setTool('split'); }}><Icon name="split"/>加入分屏</button>
      <button onClick={() => terminalEvent(context.session.id, 'selectAll')}><Icon name="expand"/>全选输出</button>
      <button onClick={() => terminalEvent(context.session.id, 'clear')}><Icon name="refresh"/>清空屏幕</button>
      <hr/>
      {!context.session.local && <button onClick={() => { actions.focus(context.session.id); setTool('tunnels'); }}><Icon name="tunnel"/>端口转发</button>}
      <button onClick={() => setTool('layout')}><Icon name="grid"/>工作区布局</button>
      <button onClick={() => setTool('shortcuts')}><Icon name="command"/>快捷键</button>
      <hr/>
      <button className="danger-text" onClick={() => actions.close(context.session.id)}><Icon name="close"/>关闭此会话</button>
    </dialog>}
  </div>;
}
