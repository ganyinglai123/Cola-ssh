import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { useAtomValue, useSetAtom, useStore } from 'jotai';
import { userError } from '@shared/connection';
import { currentSessionAtom, dockAtom, full, splitAtom, terminalSessionsAtom, toolAtom } from '../stores/terminal-atoms';
import { connectionsAtom } from '../stores/connection-atoms';
import { terminalSettingsAtom } from '../stores/settings-atoms';
import { useSessionActions, maskAtom, navigate, terminalEvent, recentAtom } from '../routes/terminal/open-session';
import { Icon } from '../Icon';
import { confirmAction } from '../lib/confirm';
import { Modal } from './Modal';

const mac = window.cola?.platform === 'darwin';
const mod = mac ? '⌘' : 'Ctrl+Shift+';
const control = mac ? '⌘' : 'Ctrl+';
export const quickKey = mod + 'K';
const hotkeys = [
  ['快速切换与操作', quickKey], ['打开新会话菜单',mod + 'T'], ['新建 SSH 连接',mod + 'N'],
  ['本地终端',mod + 'L'], ['关闭当前会话',mod + 'W'], ['搜索终端',mod + 'F'],
  ['分屏',mod + 'D'], ['命令库',mod + 'J'], ['侧边文件',mod + 'E'],
  ['切换会话', 'Ctrl+Tab'], ['切换到第 1–9 个会话', mod + '1–9'],
  ['放大或缩小终端字号',control + '+ / −'], ['字号恢复默认',control + '0'],
  ['保存远程文件',control + 'S'], ['设置',control + ','],
];

async function run(action: () => unknown) {
  try { await action(); }
  catch (error) { await confirmAction({ title:'操作未完成', message:userError(error) }); }
}

export function KeyboardHelp({ close }: { close: () => void }) {
  return <Modal title="键盘快捷键" close={close} className="shortcut-modal">
    <div className="key-list">
      {hotkeys.map(([label,key]) => <div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}
    </div>
    <p className="muted text-xs mt-4">Tab 补全命令，Esc 关闭提示。双击会话标签可重命名，拖动可以调整顺序。</p>
  </Modal>;
}

export function QuickSwitch({ tab }: { tab: string }) {
  const [open, setOpen] = useState(false);
  const store = useStore();
  const { focus, open: connect, local, close } = useSessionActions();
  const setTool = useSetAtom(toolAtom);
  const toggleDock = useSetAtom(dockAtom);
  const hosts = useAtomValue(connectionsAtom);
  const sessions = useAtomValue(terminalSessionsAtom);
  const current = useAtomValue(currentSessionAtom);
  const masked = useAtomValue(maskAtom);
  const recent = useAtomValue(recentAtom);
  const newHost = () => window.dispatchEvent(new Event('cola:new-connection'));
  const newSession = () => {
    if (!current) return newHost();
    focus(current.id);
    requestAnimationFrame(() => window.dispatchEvent(new Event('cola:new-session')));
  };
  const toggleFiles = () => {
    if (!current || current.local) return;
    navigate('terminal');
    toggleDock(v => !v);
  };
  const doSplit = () => { navigate('terminal'); setTool('split'); };
  const find = () => { if (current) { navigate('terminal'); requestAnimationFrame(() => terminalEvent(current.id,'find')); } };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.isComposing || e.altKey || document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      const ctrl = mac ? e.metaKey : e.ctrlKey;
      const normal = ctrl && (mac ? !e.shiftKey : e.shiftKey);
      const inTerm = tab === 'terminal' && !!current;
      const input = e.target instanceof Element && e.target.matches('input, textarea:not(.xterm-helper-textarea), [contenteditable=true]');
      let action: (() => unknown) | undefined;
      if (e.ctrlKey && key === 'tab' && current) {
        const i = sessions.indexOf(current);
        action = () => focus(sessions[(i + sessions.length + (e.shiftKey ? -1 : 1)) % sessions.length].id);
      } else if (ctrl && key === ',') action = () => navigate('settings');
      else if (!input && ctrl && inTerm && ['=', '+', '-', '0'].includes(key)) {
        action = () => store.set(terminalSettingsAtom, prev => ({
          ...prev, fontSize:key === '0' ? 13 : Math.min(26, Math.max(10, prev.fontSize + (key === '-' ? -1 : 1))),
        }));
      } else if (normal || (!mac && ctrl && key === 'k' && !inTerm)) {
        if (key === 'k') action = () => setOpen(true);
        else if (key === 'n') action = newHost;
        else if (key === 'l') action = local;
        else if (key === 't') action = newSession;
        else if (key === 'j') action = () => setTool('snippets');
        else if (/^Digit[1-9]$/.test(e.code)) {
          const s = sessions[Number(e.code.slice(-1))-1];
          if (s) action = () => focus(s.id);
        } else if (inTerm) {
          if (key === 'w') action = () => close(current.id);
          else if (key === 'f' && !input) action = find;
          else if (key === 'e') action = toggleFiles;
          else if (key === 'd') action = doSplit;
        }
      }
      if (action) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat || ['=', '+', '-'].includes(key)) run(action);
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  });

  const commands: Action[] = [];
  for (const s of sessions) commands.push({ icon:s.local?'local':'terminal', title:s.name, sub:'切换会话', action:() => focus(s.id) });
  const sorted = [...hosts].sort((a,b) => {
    const ranking = (id: string) => recent.includes(id) ? recent.indexOf(id) : 100;
    return ranking(a.id)-ranking(b.id);
  });
  for (const c of sorted) commands.push({
    icon:'connections', title:c.name, sub:'连接' + (c.group ? ' · ' + c.group : '') + (masked ? '' : ' · ' + c.username + '@' + c.host),
    action: () => connect(c,true),
  });
  const builtins: Action[] = [
    {icon:'local', title:'本地终端', sub:mod+'L', action:local},
    {icon:'plus', title:'新建 SSH 连接', sub:mod+'N', action:newHost},
    {icon:'snippet', title:'命令库', sub:mod+'J', action:() => setTool('snippets')},
    {icon:'grid', title:'工作区布局', sub:'保存或重新打开', action:() => setTool('layout')},
  ];
  if (current) builtins.push(
    {icon:'split',title:'分屏',sub:mod+'D',action:doSplit},
    {icon:'expand',title:'结束分屏',action:() => store.set(splitAtom,full)},
    {icon:'search',title:'搜索终端',sub:mod+'F',action:find},
    {icon:'edit',title:'重命名会话', action:() => { focus(current.id); window.dispatchEvent(new Event('cola:rename-session')); }},
  );
  if (current && !current.local) builtins.push(
    {icon:'sftp',title:'切换侧边文件',sub:mod+'E',action:toggleFiles},
    {icon:'tunnel',title:'端口转发',action:() => setTool('tunnels')},
  );
  builtins.push(
    {icon:'connections',title:'连接中心',action:() => navigate('connections')},
    {icon:'sftp',title:'文件管理',action:() => navigate('sftp')},
    {icon:'ai',title:'AI 助手',action:() => navigate('ai')},
    {icon:'settings',title:'设置',action:() => navigate('settings')},
    {icon:'command',title:'快捷键',action:() => setTool('shortcuts')},
  );
  const items = [...commands.slice(0,5), ...builtins, ...commands.slice(5)];
  return <>
    <button className="quick-switch" title={'快速切换 ' + quickKey} aria-label="快速切换" onClick={() => setOpen(true)}>
      <Icon name="search" size={15}/><span>快速切换</span><kbd>{quickKey}</kbd>
    </button>
    {open && createPortal(<Palette items={items} close={() => setOpen(false)}/>, document.body)}
  </>;
}

interface Action { title:string; sub?:string; icon:ComponentProps<typeof Icon>['name']; action:() => unknown }

function Palette({ items, close }: { items: Action[]; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter(i => words.every(word => (i.title + ' ' + (i.sub || '')).toLowerCase().includes(word))).slice(0,100);
  const active = Math.min(index,shown.length-1);
  const choose = (command?: Action) => {
    if (!command) return;
    close();
    requestAnimationFrame(() => run(command.action));
  };
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    dialog.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block:'nearest' });
  }, [active]);
  return <dialog ref={dialog} aria-label="快速切换" className="palette" onCancel={close}
    onClick={e => { if (e.target === dialog.current) close(); }}>
    <div>
      <label>
        <Icon name="search" size={18}/>
        <input role="combobox" aria-label="搜索主机、会话或操作" placeholder="搜索主机、会话或操作" aria-controls="quick-options"
          aria-expanded="true" aria-activedescendant={active >= 0 ? 'quick-' + active : undefined}
          value={query} onChange={e => { setQuery(e.target.value); setIndex(0); }} onKeyDown={e => {
            if (e.nativeEvent.isComposing || !shown.length) return;
            if (e.key === 'Enter') { e.preventDefault(); choose(shown[active]); }
            if (['ArrowUp','ArrowDown'].includes(e.key)) {
              e.preventDefault();
              setIndex((active + shown.length + (e.key === 'ArrowUp' ? -1 : 1)) % shown.length);
            }
          }}/>
        <kbd>Esc</kbd>
      </label>
      <div role="listbox" id="quick-options" aria-label="匹配的主机和操作">
        {shown.map((item,i) => <button type="button" role="option" tabIndex={-1} key={i} id={'quick-'+i}
          aria-selected={active === i} onMouseMove={() => setIndex(i)} onClick={() => choose(item)}>
          <Icon name={item.icon}/><span className="truncate">{item.title}</span><small className="truncate">{item.sub}</small>
        </button>)}
        {!shown.length && <p className="p-5 text-center muted">没有匹配项，请换个关键词</p>}
      </div>
      <footer>↑ ↓ 选择　 Enter 打开　 Esc 取消</footer>
    </div>
  </dialog>;
}
