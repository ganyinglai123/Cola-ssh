import { autoReconnectAtom, toolAtom } from '../../stores/terminal-atoms';
import { completionEnabled } from '../terminal/completion';
import { highlightPalette } from '../terminal/highlight';
import { Security } from './Security';
import { AIConfig } from './AIConfig';
import { useEffect } from 'react';
import { useAtom } from 'jotai';
import { TERMINAL_THEMES, getTheme } from '../../../shared/themes';
import { terminalSettingsAtom } from '../../stores/settings-atoms';
import { saveSettings } from '../../lib/settings';
import { Icon } from '../../Icon';

export function SettingsPage() {
  const [, setTool] = useAtom(toolAtom);
  const [auto, setAuto] = useAtom(autoReconnectAtom);
  const [completion, setCompletion] = useAtom(completionEnabled);
  const [settings, setSettings] = useAtom(terminalSettingsAtom);
  const { fontSize, fontFamily, themeId, webglEnabled } = settings;
  const palette = settings.highlight ? highlightPalette(themeId) : undefined;
  const { theme } = getTheme(themeId);
  useEffect(() => { saveSettings(settings); }, [settings]);

  return <div className="page settings">
    <div className="flex items-center justify-between"><h1>终端设置</h1>
      <div className="flex items-center gap-2"><button className="btn" onClick={() => setTool('shortcuts')}><Icon name="command"/>快捷键</button><Security /><AIConfig /></div>
    </div>
    <div className="settings-grid">
      <div>
        <h2>配色主题</h2>
        <div className="theme-list">
          {TERMINAL_THEMES.map(({ id, name, theme: colors }) => <button key={id} aria-pressed={themeId === id}
            onClick={() => setSettings({ ...settings, themeId: id })}>
            <span className="swatch" style={{ background: colors.background }}>
              {[colors.red, colors.green, colors.blue].map((color, i) => <i key={i} style={{ background: color }} />)}
            </span>
            {name}
            {themeId === id && <Icon name="check" />}
          </button>)}
        </div>
      </div>
      <div>
        <h2>效果预览</h2>
        <div className="terminal-sample" style={{ fontFamily, fontSize, color: theme.foreground, background: theme.background }}>
          <span style={{ color: palette?.good }}>user@server</span> <span style={{ color: palette?.link }}>~</span> $ pwd<br />
          /home/user<br />
          <span style={{ color: palette?.good }}>user@server</span> <span style={{ color: palette?.link }}>~</span> $ <i style={{ background: theme.cursor }} />
        </div>
        <label>字体
          <select value={fontFamily} className="field" onChange={e => setSettings({ ...settings, fontFamily: e.target.value })}>
            <option value="JetBrains Mono, SF Mono, Menlo, Monaco, Consolas, monospace">JetBrains Mono</option>
            <option value="SF Mono, Menlo, Monaco, Consolas, monospace">SF Mono</option>
            <option value="Menlo, Monaco, Consolas, monospace">Menlo</option>
            <option value="Consolas, monospace">Consolas</option>
            <option value="Courier New, monospace">Courier New</option>
          </select>
        </label>
        <label className="flex items-center gap-4">字号
          <input type="range" aria-label="字号" min={10} max={26} value={fontSize} className="flex-1"
            onChange={e => setSettings({ ...settings, fontSize: Number(e.target.value) })} />
          <span className="tabular-nums">{fontSize} px</span>
        </label>
        <div className="flex items-center justify-between mb-4">
          <span>终端命令提示 <span className="text-xs muted ml-2">Tab 补全，Esc 关闭</span></span>
          <button role="switch" className="switch" aria-label="终端命令提示" aria-checked={completion}
            onClick={() => setCompletion(!completion)}><span /></button>
        </div>
        <div className="flex items-center justify-between mb-4">
          <span>终端文本高亮</span>
          <button role="switch" className="switch" aria-label="终端文本高亮" aria-checked={settings.highlight}
            onClick={() => setSettings({ ...settings, highlight: !settings.highlight })}><span /></button>
        </div>
        <div className="flex items-center justify-between">
          <span>WebGL 渲染加速</span>
          <button role="switch" className="switch" aria-label="WebGL 渲染加速" aria-checked={webglEnabled}
            onClick={() => setSettings({ ...settings, webglEnabled: !webglEnabled })}><span /></button>
        </div>
        <div className="flex items-center justify-between mt-4">
          <span>网络异常后自动重连 <span className="text-xs muted">最多 3 次</span></span>
          <button role="switch" aria-label="网络异常后自动重连" className="switch" aria-checked={auto} onClick={() => setAuto(!auto)}><span/></button>
        </div>
        <label>回滚行数<select className="field" aria-label="回滚行数" value={settings.scrollback} onChange={e => setSettings({ ...settings, scrollback:Number(e.target.value) })}>
          {[1000,5000,10000,30000,50000].map(v => <option key={v} value={v}>{v.toLocaleString()} 行</option>)}</select></label>
        <label>光标形状<select className="field" aria-label="光标形状" value={settings.cursorStyle} onChange={e => setSettings({ ...settings, cursorStyle:e.target.value as typeof settings.cursorStyle })}>
          <option value="block">方块</option><option value="bar">竖线</option><option value="underline">下划线</option></select></label>
        <div className="flex items-center justify-between mt-4">
          <span>光标闪烁</span><button role="switch" className="switch" aria-label="光标闪烁" aria-checked={settings.cursorBlink} onClick={() => setSettings({ ...settings, cursorBlink:!settings.cursorBlink })}><span/></button>
        </div>
      </div>
    </div>
  </div>;
}
