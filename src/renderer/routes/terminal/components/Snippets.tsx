import { useEffect, useState } from 'react';
import { useAtomValue } from 'jotai';
import { userError } from '@shared/connection';
import type { Snippet, SnippetInfo } from '@shared/types/tools';
import { Icon } from '../../../Icon';
import { currentSessionAtom } from '../../../stores/terminal-atoms';
import { Modal } from '../../../components/Modal';
import { confirmAction } from '../../../lib/confirm';
import { navigate, terminalEvent } from '../open-session';

const templates: Snippet[] = [
  ['当前目录与文件', 'ls -lah', '文件'],
  ['文件末尾 100 行', 'tail -n 100 -- {{文件路径}}', '文件'],
  ['磁盘空间', 'df -h', '系统'],
  ['系统负载', 'uptime', '系统'],
  ['内存用量', 'free -h', 'Linux'],
  ['服务状态', 'systemctl status {{服务名}} --no-pager', 'Linux'],
  ['服务近期日志', 'journalctl -u {{服务名}} -n 50 --no-pager', 'Linux'],
  ['运行中的容器', 'docker ps', '容器'],
  ['容器近期日志', 'docker logs --tail 100 {{容器名}}', '容器'],
  ['最近十次提交', 'git log --oneline -10', 'Git'],
  ['本地改动', 'git status --short', 'Git'],
  ['文件系统空间', 'Get-PSDrive -PSProvider FileSystem', 'PowerShell'],
].map(([name,command,category], index) => ({ name, command, category, id: 'builtin-' + index, updatedAt: 0 }));
const blank: Snippet = { name: '', category: '', command: '', id:'', updatedAt:0 };
const variable = /\{\{([\p{L}\p{N}_ -]{1,32})\}\}/gu;

export function Snippets({ close }: { close: () => void }) {
  const current = useAtomValue(currentSessionAtom);
  const [list, setList] = useState<SnippetInfo[]>([]);
  const [selected, setSelected] = useState<Snippet>(templates[0]);
  const [draft, setDraft] = useState<Snippet>();
  const [query, setQuery] = useState('');
  const [values, setValues] = useState<Record<string,string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { window.cola.snippets().then(setList).catch(err => setError(userError(err))); }, []);
  const all = [...list, ...templates].filter(item => (item.name + ' ' + item.category).toLowerCase().includes(query.trim().toLowerCase()));
  const names = [...new Set(Array.from(selected.command.matchAll(variable), m => m[1]))];
  const valid = names.every(name => Object.hasOwn(values,name) && values[name].trim());
  const preview = selected.command.replace(variable, (full, key) => Object.hasOwn(values,key) ? values[key] || full : full);
  const builtIn = selected.id.startsWith('builtin-');
  function reset(item: Snippet) {
    setSelected(item);
    setDraft(undefined);
    setValues({});
    setError('');
    setCopied(false);
  }
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await task(); } catch (e) { setError(userError(e)); }
    finally { setBusy(false); }
  }
  const choose = (item: SnippetInfo) => run(async () => {
    const builtin = templates.find(t => t.id === item.id);
    reset(builtin || await window.cola.readSnippet(item.id));
  });
  async function remove() {
    if (!await confirmAction({ title: '删除常用命令？', message: '将从本机移除「' + selected.name + '」。', icon: 'trash', action: '删除命令' })) return;
    run(async () => { setList(await window.cola.deleteSnippet(selected.id)); reset(templates[0]); });
  }
  function fill() {
    if (!current) return;
    if (!terminalEvent(current.id,'fill', preview)) {
      setError('请先回到空的 Shell 提示符。未能识别提示符时可用「复制」手动粘贴。');
      return;
    }
    close();
    navigate('terminal');
    requestAnimationFrame(() => terminalEvent(current.id,'focus'));
  }

  return <Modal title="命令库" className="snippet-dialog" close={close} busy={busy}>
    <div className="snippet-grid">
      <div>
        <div className="flex gap-2 items-center">
          <input type="search" aria-label="搜索命令" placeholder="搜索名称、分类" className="!mt-0" value={query} onChange={e => setQuery(e.target.value)}/>
          <button className="btn icon" title="新建命令" disabled={!!draft || busy} onClick={() => { setDraft(blank); setError(''); }}><Icon name="plus" size={20}/></button>
        </div>
        <div className="snippet-list">
          {all.map(item => <button key={item.id} disabled={!!draft || busy} aria-pressed={selected.id === item.id}
            onClick={() => choose(item)}>
            <span className="truncate">{item.name}</span><small className="truncate">{item.category || '我的命令'}</small>
          </button>)}
          {!all.length && <p className="muted p-3">没有匹配的命令</p>}
        </div>
      </div>
      <div className="snippet-body">
        {draft ? <form onSubmit={e => {
          e.preventDefault();
          run(async () => {
            const updated = await window.cola.saveSnippet(draft);
            setList(updated);
            setQuery('');
            reset({ ...draft, ...updated.find(item => item.id === draft.id) || updated[0], command: draft.command.trim() });
          });
        }}>
          <div className="grid grid-cols-2 gap-3">
            <label>命令名称<input required maxLength={100} value={draft.name} onChange={e => setDraft({ ...draft, name:e.target.value })}/></label>
            <label>分类<input maxLength={60} placeholder="选填" value={draft.category} onChange={e => setDraft({ ...draft, category:e.target.value })}/></label>
          </div>
          <label>单行命令<textarea required maxLength={2048} rows={4} spellCheck={false} value={draft.command}
            placeholder="如 tail -n 50 -- {{文件路径}}" onChange={e => setDraft({ ...draft, command:e.target.value })}/></label>
          <p className="muted text-xs leading-relaxed">双花括号标记使用时填写的参数。命令正文在本机加密，名称和分类仅用于搜索。请勿保存密码。</p>
          <div className="dialog-actions">
            <button type="button" className="btn" disabled={busy} onClick={() => reset(selected)}>取消</button>
            <button className="btn primary" disabled={busy}>保存命令</button>
          </div>
        </form> : <>
          <div className="flex items-center gap-2">
            <h3 className="truncate mr-auto">{selected.name}</h3>
            {!builtIn && <button title="删除命令" className="btn icon danger" onClick={remove}><Icon name="trash"/></button>}
            <button title={builtIn ? '另存为我的命令' : '编辑命令'} className="btn icon"
              onClick={() => setDraft(builtIn ? { ...selected, id:'', updatedAt:0 } : selected)}><Icon name={builtIn ? 'copy' : 'edit'}/></button>
          </div>
          <pre>{preview}</pre>
          {names.map(name => <label key={name}>{name}<input value={Object.hasOwn(values, name) ? values[name] : ''} maxLength={256}
            placeholder="按原样替换，请自行添加必要的引号" onChange={e => { setCopied(false); setValues({ ...values, [name]:e.target.value }); }} /></label>)}
          <p className="muted text-xs leading-relaxed">
            {current ? '当前终端 · ' + current.name + '。填入后请检查命令，按回车执行。' : '打开终端后，可以将命令填入空白提示符。'}
          </p>
          <div className="dialog-actions">
            <button className="btn" disabled={!valid || busy} onClick={() => run(async () => {
              await navigator.clipboard.writeText(preview);
              setCopied(true);
            })}><Icon name={copied ? 'check' : 'copy'}/>{copied ? '已复制' : '复制'}</button>
            <button className="btn primary" disabled={!valid || busy || current?.status !== 'connected'} onClick={fill}>填入终端</button>
          </div>
        </>}
        {error && <p className="error mt-2" role="alert">{error}</p>}
      </div>
    </div>
  </Modal>;
}
