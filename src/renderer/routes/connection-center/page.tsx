import { Security } from '../settings/Security';
import type { LoginSecrets } from '@shared/types/security';
import { confirmAction } from '../../lib/confirm';
import { useEffect, useRef, useState } from 'react';
import { atomWithStorage } from 'jotai/utils';
import { useAtom, useAtomValue } from 'jotai';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import { ConnectionCard } from './components/ConnectionCard';
import { ConnectDialog } from './components/ConnectDialog';
import { connectionsAtom } from '../../stores/connection-atoms';
import { terminalSessionsAtom } from '../../stores/terminal-atoms';
import { Icon } from '../../Icon';
import { useSessionActions, connectionOf, maskAtom, recentAtom } from '../terminal/open-session';
import { cola } from '../../lib/api';

const favoritesAtom = atomWithStorage<string[]>('cola-favorites', []);

function message(err: unknown) {
  return (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method .*?: Error: /, '');
}

export function ConnectionCenter() {
  const [connections, setConnections] = useAtom(connectionsAtom);
  const sessions = useAtomValue(terminalSessionsAtom);
  const { open, local } = useSessionActions();
  const [dialog, setDialog] = useState<SSHConnectionConfig | 'new' | null>(null);
  const [pending, setPending] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useAtom(favoritesAtom);
  const [recent, setRecent] = useAtom(recentAtom);
  const [masked, setMasked] = useAtom(maskAtom);
  const [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState<{ key: 'name' | 'host'; order: number }>();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    cola.getConnections().then(list => {
      if (mounted) setConnections(list);
    }).catch(err => { if (mounted) setError('读取连接失败，' + message(err)); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [setConnections]);

  useEffect(() => {
    const create = () => {
      window.dispatchEvent(new CustomEvent('cola:navigate', { detail: 'connections' }));
      setDialog('new');
    };
    window.addEventListener('cola:new-connection', create);
    return () => window.removeEventListener('cola:new-connection', create);
  }, []);

  async function connect(config: SSHConnectionConfig, forceNew = false, once?: LoginSecrets) {
    if (pending) return;
    setError('');
    setPending(config.id);
    try {
      await open(config, forceNew, once);
    } catch (err) {
      setError(`「${config.name}」连接失败，${message(err)}`);
    } finally { setPending(''); }
  }

  async function save(config: SSHConnectionConfig, open: boolean) {
    const saved = await (dialog === 'new' ? cola.addConnection(config) : cola.updateConnection(config));
    setConnections(prev => [saved, ...prev.filter(c => c.id !== saved.id)]);
    setDialog(null);
    setSearch('');
    setFilter('all');
    setError('');
    if (open) await connect(saved, true, config.remember === false ? {
      password: config.password, privateKey: config.privateKey, passphrase: config.passphrase, proxyPassword: config.proxy?.password,
    } : undefined);
  }

  async function remove(config: SSHConnectionConfig) {
    const detail = online.has(config.id) ? '当前终端会继续运行，关闭后需要重新添加连接。' : '此操作不会删除服务器上的文件。';
    if (!await confirmAction({
      title: '删除本机连接？', icon: 'trash', action: '删除连接',
      message: `将移除「${config.name}」及其保存在本机的认证信息。${detail}`,
    })) return;
    try {
      await cola.deleteConnection(config.id);
      setFavorites(prev => prev.filter(id => id !== config.id));
      setRecent(prev => prev.filter(id => id !== config.id));
      setConnections(prev => prev.filter(c => c.id !== config.id));
      setError('');
    } catch (err) { setError(message(err)); }
  }

  async function importFile(file: File) {
    try {
      const json = JSON.parse(await file.text());
      const added = await cola.importConnections(Array.isArray(json) ? json : json?.connections);
      setConnections(prev => [...added, ...prev]);
      setSearch('');
      setFilter('all');
      setError('');
    } catch (err) {
      setError(err instanceof SyntaxError ? '导入失败，请选择有效的 JSON 文件。' : '导入失败，' + message(err));
    }
  }

  async function exportFile() {
    try {
      const data = await cola.exportConnections();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cola-ssh-connections.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(message(err)); }
  }

  const online = new Set(sessions.filter(s => s.status === 'connected').map(connectionOf));
  const groups = Array.from(new Set(connections.flatMap(c => c.group ? [c.group] : []))).sort();
  const shortcuts = [
    { id: 'all', name: '全部主机', icon: 'connections', items: connections },
    { id: 'online', name: '在线会话', icon: 'terminal', items: connections.filter(c => online.has(c.id)) },
    { id: 'favorites', name: '我的收藏', icon: 'star', items: connections.filter(c => favorites.includes(c.id)) },
    { id: 'recent', name: '最近连接', icon: 'recent', items: connections.filter(c => recent.includes(c.id))
      .sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id)) },
  ] as const;
  const folders = [...groups, ''].map(name => ({
    id: 'group:' + name, name: name || '未分组', icon: 'sftp' as const,
    items: connections.filter(c => (c.group || '') === name),
  }));
  const current = [...shortcuts, ...folders].find(f => f.id === filter) ?? shortcuts[0];
  const query = search.trim().toLowerCase().replace(/^ssh +/, '');
  const filtered = current.items.filter(c => [c.name, c.group || '', c.username + '@' + c.host + ':' + c.port].some(
    value => value.toLowerCase().includes(query)
  ));
  if (sort) filtered.sort((a, b) => sort.order * a[sort.key].localeCompare(b[sort.key], 'zh-CN', { numeric: true }));

  function sidebarItem(item: typeof shortcuts[number] | typeof folders[number]) {
    return <button key={item.id} aria-current={current.id === item.id ? 'true' : undefined} onClick={() => {
      setFilter(item.id);
      setSort(undefined);
      setSearch('');
    }}>
      <Icon name={item.icon} /><span className="truncate">{item.name}</span><span>{item.items.length}</span>
    </button>;
  }
  function sortButton(key: 'name' | 'host', label: string) {
    return <button onClick={() => setSort({ key, order: sort?.key === key ? -sort.order : 1 })}>
      {label}{sort?.key === key ? (sort.order > 0 ? ' ↑' : ' ↓') : <Icon name="sort" size={13} />}
    </button>;
  }

  const actions = <>
    <button className="btn" onClick={() => fileInput.current?.click()} disabled={!!pending}><Icon name="upload" />导入 JSON</button>
    {connections.length > 0 && <button className="btn" onClick={exportFile} title="仅导出连接配置，不含密码、私钥和口令"><Icon name="download" />导出</button>}
    <button className="btn primary" disabled={!!pending} onClick={() => setDialog('new')}><Icon name="plus" size={18} />新建连接</button>
  </>;
  const notice = error && <p className="error py-2" role="alert">{error}</p>;
  if (loading) return <p className="page muted">正在读取连接…</p>;
  return <>
    <input hidden type="file" ref={fileInput} accept=".json,application/json" onChange={e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) importFile(file);
    }} />
    <div className="library">
      {!collapsed && <aside aria-label="主机分类">
        <div className="sidebar-title">SSH 连接</div>
        {shortcuts.map(sidebarItem)}
        <div className="sidebar-title folder-title">主机分组</div>
        {folders.map(sidebarItem)}
      </aside>}
      <div className="library-content">
        <div className="library-tools">
          <button className="btn icon" aria-label={collapsed ? '展开侧栏' : '收起侧栏'} onClick={() => setCollapsed(!collapsed)}><Icon name="sidebar" size={18} /></button>
          <h1 className="truncate">{current.name}</h1>
          {connections.length > 0 && <>
            <label className="search"><Icon name="search" /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="搜索主机、地址或用户" aria-label="搜索连接" /></label>
            <button className="btn icon" aria-label={masked ? '显示地址' : '隐藏地址'} title="显示或隐藏列表中的地址和用户名" onClick={() => setMasked(!masked)}><Icon name={masked ? 'hidden' : 'eye'} /></button>
            {actions}
          </>}
        </div>
        {!connections.length ? <div className="empty">
          <svg width="88" height="72" viewBox="0 0 88 72" fill="none" aria-hidden="true">
            <g strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="22" y="5" width="60" height="20" rx="5" fill="#202a28" stroke="#679582" />
              <rect x="22" y="29" width="60" height="20" rx="5" fill="#202a28" stroke="#679582" />
              <path d="M31 15h19m18 0h.5m5.5 0h.5M68 39h.5m5.5 0h.5" stroke="currentColor" />
              <rect x="5" y="24" width="50" height="40" rx="7" fill="#173328" stroke="currentColor" />
              <path d="m16 36 8 8-8 8m14 0h13" stroke="currentColor" strokeWidth="3" />
            </g>
          </svg>
          <h1>连接你的第一台主机</h1>
          <p>新建 SSH 连接，或从 JSON 文件导入已有配置。</p>
          <div className="actions">{actions}</div>
          <button className="empty-local" onClick={() => local().catch(e => setError(message(e)))}><Icon name="local"/>打开本地终端</button>
          {notice}
        </div> : <>
          {notice}
          <Security legacyNotice={connections.some(c => c.saved?.legacy)} />
          <div className="host-scroll">
            <div className="host-row host-heading">
              <span />
              {sortButton('name', '名称')}{sortButton('host', '地址')}
              <span>用户</span><span>端口</span><span className="auth-column">认证</span><span>操作</span>
            </div>
            <ul>
              {filtered.map(c => <ConnectionCard key={c.id} connection={c}
                online={online.has(c.id)} favorite={favorites.includes(c.id)} masked={masked}
                onFavorite={() => setFavorites(prev => prev.includes(c.id) ? prev.filter(id => id !== c.id) : [...prev, c.id])}
                connecting={pending === c.id} busy={!!pending}
                onConnect={() => connect(c)} onEdit={() => setDialog(c)} onDelete={() => remove(c)} />)}
            </ul>
            {!filtered.length && <p className="py-10 muted text-center">{search ? '没有匹配的主机' :
              filter === 'favorites' ? '点击主机名称前的星标即可收藏' : '暂无' + current.name}</p>}
          </div>
        </>}
      </div>
    </div>
    {dialog && <ConnectDialog config={dialog === 'new' ? undefined : dialog} groups={groups}
      defaultGroup={filter.startsWith('group:') ? filter.slice(6) : undefined}
      onClose={() => setDialog(null)} onSave={save} />}
  </>;
}
