import { uploading } from './upload-state';
import { confirmAction } from '../../lib/confirm';
import { Uploads } from './Uploads';
import { useEffect, useRef, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import type { SFTPFileInfo } from '@shared/types/ssh';
import { activeConnectionIdAtom } from '../../stores/connection-atoms';
import { terminalSessionsAtom, type TerminalSession } from '../../stores/terminal-atoms';
import { cola } from '../../lib/api';
import { Icon } from '../../Icon';
import { NoSession } from '../terminal/page';

const displaySize = (bytes: number) => bytes < 1024 ? bytes + ' B' :
  bytes < 1048576 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB';

export function SFTPPage({ visible, docked }: { visible: boolean; docked: boolean }) {
  const sessions = useAtomValue(terminalSessionsAtom).filter(s => !s.local);
  const selected = useAtomValue(activeConnectionIdAtom);
  const active = sessions.some(s => s.id === selected) ? selected : sessions[0]?.id;
  if (!sessions.length) return <NoSession files />;
  return sessions.map(session => <FileBrowser key={session.id} session={session}
    visible={visible && session.id === active} />);
}

function FileBrowser({ session, visible }: { session: TerminalSession; visible: boolean }) {
  const { id, status, dirty } = session;
  const setSessions = useSetAtom(terminalSessionsAtom);
  const [cwd, setCwd] = useState('');
  const [items, setItems] = useState<SFTPFileInfo[]>([]);
  const [selected, setSelected] = useState<SFTPFileInfo | null>(null);
  const [document, setDocument] = useState<{ original: string; text: string; crlf: boolean; version:string } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [folder, setFolder] = useState('');
  const started = useRef(false);
  const online = status === 'connected';
  const locked = !!busy || !online;
  const parent = cwd.slice(0, cwd.lastIndexOf('/')) || '/';

  function markDirty(value: boolean) {
    if (!!dirty !== value) setSessions(prev => prev.map(s => s.id === id ? { ...s, dirty: value } : s));
  }

  function discard() {
    return !dirty || confirmAction({
      title: '放弃文件修改？', icon: 'file', action: '放弃修改',
      message: `「${selected?.name}」尚未保存。`, warning: '继续操作会丢失本次修改。',
    });
  }

  function select(file: SFTPFileInfo | null) {
    setSelected(file);
    setDocument(null);
    setNotice('');
    setError('');
    markDirty(false);
  }

  async function run(label: string, task: () => Promise<void>) {
    if (locked) return;
    setBusy(label);
    setError('');
    setNotice('');
    try { await task(); }
    catch (err) {
      const reason = (err as Error).message.replace(/^Error invoking remote method .*?: Error: /, '');
      setError(label + '失败，' + reason);
    } finally { setBusy(''); }
  }

  async function list(path = cwd || '~') {
    const result: { items: SFTPFileInfo[]; cwd: string } = await cola.sftpList(id, path);
    setItems(result.items.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name)));
    setCwd(result.cwd);
    if (result.cwd !== cwd) {
      select(null);
      setCreating(false);
      setFolder('');
    }
  }

  useEffect(() => {
    if (visible && online && !started.current) {
      started.current = true;
      run('打开主目录', () => list());
    }
  }, [visible, online]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!confirm('远程文件有未保存的修改，仍要退出吗？')) event.returnValue = false;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function navigate(path: string) {
    if (await discard()) run('打开目录', () => list(path));
  }

  async function open(file: SFTPFileInfo) {
    if (file.isDir) return navigate(file.path);
    if (selected?.path === file.path && document) return;
    if (!await discard()) return;
    select(file);
    run('读取文件', async () => {
      if (!file.isFile) throw new Error('仅支持编辑普通文件');
      if (file.size > 2097152) throw new Error('文件超过 2 MB，请下载后查看');
      const { text:raw,version } = await cola.sftpRead(id, file.path);
      const text = raw.replaceAll('\r\n', '\n');
      setDocument({ original: text, text, version, crlf: raw.includes('\r\n') });
    });
  }

  function save() {
    if (!selected || !document || !dirty) return;
    run('保存', async () => {
      const {version} = await cola.sftpWrite(id, selected.path, document.crlf ? document.text.replaceAll('\n', '\r\n') : document.text, document.version);
      setDocument({ ...document, version, original: document.text });
      markDirty(false);
      setNotice('已保存');
      await list();
    });
  }

  async function remove() {
    if (!selected || !await confirmAction({
      title: selected.isDir ? '删除远程目录？' : '删除远程文件？',
      message: `将从「${session.name}」删除 ${selected.path}`,
      action: '确认删除', icon: 'trash', warning: dirty ? '未保存的修改也会丢失。此操作无法撤销。' : '此操作无法撤销。',
    })) return;
    run('删除', async () => {
      await cola.sftpDelete(id, selected.path, selected.isDir);
      select(null);
      await list();
    });
  }

  function createFolder() {
    const name = folder.trim();
    if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\0')) {
      setError('请输入有效的单层目录名');
      return;
    }
    run('新建目录', async () => {
      await cola.sftpMkdir(id, (cwd === '/' ? '' : cwd) + '/' + name);
      setCreating(false);
      setFolder('');
      await list();
    });
  }

  return <div className="files" style={{ display: visible ? undefined : 'none' }}>
    <div className="browser">
      <div className="file-tools">
        <button className="btn icon" aria-label="上级目录" disabled={locked || !cwd || cwd === '/'} onClick={() => navigate(parent)}><Icon name="back" /></button>
        <button className="btn icon" aria-label="刷新" disabled={locked} onClick={() => run('刷新', () => list())}><Icon name="refresh" /></button>
        <strong className="truncate mr-auto" title={session.host}>{session.name}</strong>
        <button className="btn" disabled={locked || !cwd} onClick={() => setCreating(true)}><Icon name="plus" />新建目录</button>
        <button className="btn" title="不会覆盖同名文件" disabled={locked || !cwd} onClick={() => run('上传', async () => {
          uploading.add(id);
          const result = await cola.sftpUpload(id, cwd).finally(() => uploading.delete(id));
          if (result) {
            await list();
            setNotice(result.failed ? `${result.failed} 项失败，请查看传输列表` : result.canceled ? '已取消传输' : '上传完成');
          }
        })}><Icon name="upload" />上传</button>
      </div>
      <div className="file-path">
        <span className="truncate" title={cwd}>{cwd || '主目录'}</span>
        <span className="shrink-0" role="status">{busy ? busy + '中…' : notice || items.length + ' 项'}</span>
      </div>
      {creating && <form className="flex gap-2 px-4 pb-3" onSubmit={e => { e.preventDefault(); createFolder(); }}>
        <input className="field" autoFocus aria-label="目录名" value={folder} onChange={e => setFolder(e.target.value)} placeholder="目录名" />
        <button className="btn primary" disabled={locked}>创建</button>
        <button className="btn" type="button" onClick={() => setCreating(false)}>取消</button>
      </form>}
      {(!online || error) && <p role="alert" className="error px-4 py-2">{online ? error : '会话已断开，未保存的文本仍可复制。'}</p>}
      <div className="overflow-auto flex-1">
        <div className="file-row file-heading"><span>名称</span><span>大小</span><span>修改时间</span></div>
        {items.map(item => <button key={item.path} className="file-row" aria-pressed={selected?.path === item.path}
          disabled={locked} title={item.name} onClick={async () => {
            if (item.path !== selected?.path && await discard()) select(item);
          }} onDoubleClick={() => open(item)} onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); open(item); }
          }}>
          <span className="flex gap-2 items-center min-w-0"><Icon name={item.isDir ? 'sftp' : 'file'} /><span className="truncate">{item.name}</span></span>
          <span>{item.isDir ? '—' : displaySize(item.size)}</span>
          <span>{new Date(item.modifyTime).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}</span>
        </button>)}
        {!items.length && !busy && !error && online && <p className="muted text-center py-10">目录为空</p>}
      </div>
      <Uploads id={id} locked={locked} retry={item => run('重试',async () => {
        uploading.add(id);
        try {
          if (item.direction==='upload') { await window.cola.retryUpload(id,item.id); await list(); }
          else await cola.sftpDownload(id,item.remotePath);
        } finally { uploading.delete(id); }
      })} />
    </div>
    <div className="editor">
      <div className="file-tools">
        <span className="truncate mr-auto" title={selected?.path}>{dirty ? '● ' : ''}{selected?.name || '未选择文件'}</span>
        <button className="btn icon" title="下载" aria-label="下载" disabled={locked || !selected?.isFile} onClick={() => run('下载', async () => {
          uploading.add(id);
          try { if (await cola.sftpDownload(id, selected!.path)) setNotice('下载完成'); }
          finally { uploading.delete(id); }
        })}><Icon name="download" /></button>
        <button className="btn icon danger" aria-label="删除" title="删除" disabled={locked || !selected} onClick={remove}><Icon name="trash" /></button>
        <button className="btn primary" disabled={locked || !dirty} onClick={save}>保存</button>
      </div>
      {document ? <textarea aria-label="文件内容" spellCheck={false} readOnly={locked} value={document.text}
        onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } }}
        onChange={e => {
          setDocument({ ...document, text: e.target.value });
          markDirty(e.target.value !== document.original);
          setNotice('');
        }} /> : <div className="m-auto text-center muted">
          {selected ? <button className="btn" disabled={locked} onClick={() => open(selected)}>{selected.isDir ? '进入目录' : '打开文件'}</button> : '双击文件或按回车键打开'}
        </div>}
    </div>
  </div>;
}
