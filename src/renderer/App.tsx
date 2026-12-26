import { useEffect, useState } from 'react';
import { Provider, useAtom, useAtomValue } from 'jotai';
import { ConnectionCenter } from './routes/connection-center/page';
import { TerminalPage } from './routes/terminal/page';
import { SFTPPage } from './routes/sftp/page';
import { AIChatPage } from './routes/ai-chat/page';
import { SettingsPage } from './routes/settings/page';
import { QuickSwitch, KeyboardHelp } from './components/CommandPalette';
import { Tunnels } from './routes/terminal/components/Tunnels';
import { Layouts } from './routes/terminal/components/Layouts';
import { Snippets } from './routes/terminal/components/Snippets';
import { ResizeHandle } from './components/ResizeHandle';
import { terminalSessionsAtom, toolAtom, pendingAtom, currentSessionAtom, dockAtom } from './stores/terminal-atoms';
import { SecurityDialogs } from './components/SecurityDialogs';
import { Icon } from './Icon';

const tabs = [
  ['connections', '连接中心'], ['terminal', '终端'], ['sftp', '文件'],
  ['ai', 'AI 助手'], ['settings', '设置'],
] as const;
type Tab = typeof tabs[number][0];

function Workspace() {
  const [tab, setTab] = useState<Tab>('connections');
  const sessions = useAtomValue(terminalSessionsAtom);
  const pending = useAtomValue(pendingAtom);
  const [tool, setTool] = useAtom(toolAtom);
  const current = useAtomValue(currentSessionAtom);
  const dock = useAtomValue(dockAtom);
  const docked = tab === 'terminal' && dock && current && !current.local;
  const [ratio, setRatio] = useState(.64);
  const closeTool = () => setTool(null);
  const count = sessions.filter(s => s.status === 'connected').length;

  useEffect(() => {
    const handler = (e: Event) => {
      const target = (e as CustomEvent).detail;
      if (tabs.some(([id]) => id === target)) setTab(target);
    };
    window.addEventListener('cola:navigate', handler);
    return () => window.removeEventListener('cola:navigate', handler);
  }, []);

  return (
    <div className="workspace">
      <header className={window.cola?.platform === 'darwin' ? 'titlebar mac' : 'titlebar'}>
        <div className="wordmark"><img src={new URL('./brand.png', import.meta.url).href} width={32} height={32} alt="" draggable={false} />Cola-ssh{document.documentElement.dataset.preview && <small className="preview-flag" title="与正式版数据分开保存">预览</small>}</div>
        <nav aria-label="工作区">
          {tabs.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
              <Icon name={id} size={17} />{label}
              {id === 'terminal' && count > 0 && <span className="session-count">{count}</span>}
            </button>
          ))}
        </nav>
        <QuickSwitch tab={tab}/>
      </header>
      <main className={docked ? 'with-dock' : ''} style={docked ? { gridTemplateColumns: ratio + 'fr 5px ' + (1-ratio) + 'fr' } : {}}>
        <section hidden={tab !== 'connections'}><ConnectionCenter /></section>
        <section hidden={tab !== 'terminal'}><TerminalPage visible={tab === 'terminal'} /></section>
        {docked && <ResizeHandle vertical value={ratio} min={.40} max={.68} change={setRatio} label="调整侧边文件宽度" />}
        <section hidden={tab !== 'sftp' && !docked}><SFTPPage visible={tab === 'sftp' || !!docked} docked={!!docked} /></section>
        <section hidden={tab !== 'ai'}><AIChatPage /></section>
        {tab === 'settings' && <section><SettingsPage /></section>}
      </main>
      {pending.length > 0 && <div className="pending-connections">
        {pending.map(p => <div key={p.id}><span className="truncate">正在连接 {p.name}</span>
          <button onClick={() => window.cola.sshDisconnect(p.id)}>取消连接</button></div>)}
      </div>}
      {tool === 'snippets' && <Snippets close={closeTool}/>}
      {tool === 'tunnels' && <Tunnels close={closeTool}/>}
      {tool === 'layout' && <Layouts close={closeTool}/>}
      {tool === 'shortcuts' && <KeyboardHelp close={closeTool}/>}
      <SecurityDialogs />
    </div>
  );
}

export default function App() {
  return <Provider><Workspace /></Provider>;
}
