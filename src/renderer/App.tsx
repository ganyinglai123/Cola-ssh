import { useEffect, useState } from 'react';
import { Provider, useAtomValue } from 'jotai';
import { ConnectionCenter } from './routes/connection-center/page';
import { TerminalPage } from './routes/terminal/page';
import { SFTPPage } from './routes/sftp/page';
import { AIChatPage } from './routes/ai-chat/page';
import { SettingsPage } from './routes/settings/page';
import { terminalSessionsAtom } from './stores/terminal-atoms';
import { Icon } from './Icon';

const tabs = [
  ['connections', '连接中心'], ['terminal', '终端'], ['sftp', '文件'],
  ['ai', 'AI 助手'], ['settings', '设置'],
] as const;
type Tab = typeof tabs[number][0];

function Workspace() {
  const [tab, setTab] = useState<Tab>('connections');
  const sessions = useAtomValue(terminalSessionsAtom);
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
        <div className="wordmark"><img src={new URL('./brand.png', import.meta.url).href} width={32} height={32} alt="" draggable={false} />Cola-ssh</div>
        <nav aria-label="工作区">
          {tabs.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
              <Icon name={id} size={17} />{label}
              {id === 'terminal' && count > 0 && <span className="session-count">{count}</span>}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <section hidden={tab !== 'connections'}><ConnectionCenter /></section>
        <section hidden={tab !== 'terminal'}><TerminalPage visible={tab === 'terminal'} /></section>
        <section hidden={tab !== 'sftp'}><SFTPPage visible={tab === 'sftp'} /></section>
        <section hidden={tab !== 'ai'}><AIChatPage /></section>
        {tab === 'settings' && <section><SettingsPage /></section>}
      </main>
    </div>
  );
}

export default function App() {
  return <Provider><Workspace /></Provider>;
}
