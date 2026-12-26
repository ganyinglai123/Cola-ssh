import { decorateTerminal } from '../highlight';
import { TerminalTools } from './TerminalTools';
import { useEffect, useRef, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { terminalSettingsAtom } from '../../../stores/settings-atoms';
import { terminalSessionsAtom } from '../../../stores/terminal-atoms';
import { getTheme } from '../../../../shared/themes';
import { cola } from '../../../lib/api';

const bytes = (binary: string) => Uint8Array.from(binary, char => char.charCodeAt(0));

export default function TerminalView({ id, connected }: { id: string; connected: boolean }) {
  const [terminal, setTerminal] = useState<Terminal>();
  const container = useRef<HTMLDivElement>(null);
  const settings = useAtomValue(terminalSettingsAtom);
  const initial = useRef(settings);
  const setSessions = useSetAtom(terminalSessionsAtom);
  const view = useRef<{ term: Terminal; fit: () => void } | null>(null);

  useEffect(() => {
    const element = container.current!;
    const s = initial.current;
    const term = new Terminal({
      theme: getTheme(s.themeId).theme, fontFamily: s.fontFamily, fontSize: s.fontSize,
      cursorBlink: true, lineHeight: 1.2, scrollback: 10000, allowProposedApi: true,
    });
    const addon = new FitAddon();
    term.loadAddon(addon);
    term.loadAddon(new WebLinksAddon());
    term.open(element);
    setTerminal(term);
    const fit = () => {
      if (element.clientWidth && element.clientHeight) addon.fit();
    };
    view.current = { term, fit };
    fit();
    term.onData(data => cola.write(id, data));
    term.onBinary(data => cola.write(id, bytes(data)));
    term.onResize(({ cols, rows }) => cola.resize(id, cols, rows));
    const unsubscribe = cola.onData(payload => {
      if (payload.sessionId === id) term.write(bytes(atob(payload.data)));
    });
    cola.resize(id, term.cols, term.rows);
    cola.attach(id).catch((err: Error) => {
      setSessions(prev => prev.map(session => session.id === id
        ? { ...session, status: 'error', error: err.message } : session));
    });
    let visible = false;
    const observer = new ResizeObserver(() => {
      fit();
      const shown = element.clientWidth > 0 && element.clientHeight > 0;
      if (shown && !visible) term.focus();
      visible = shown;
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      unsubscribe();
      term.dispose();
      view.current = null;
    };
  }, [id, setSessions]);

  useEffect(() => {
    const { term, fit } = view.current!;
    term.options.theme = getTheme(settings.themeId).theme;
    term.options.fontSize = settings.fontSize;
    term.options.fontFamily = settings.fontFamily;
    term.options.disableStdin = !connected;
    fit();
  }, [settings, connected]);

  useEffect(() => {
    if (settings.highlight && view.current) return decorateTerminal(view.current.term, settings.themeId);
  }, [settings.highlight, settings.themeId]);

  useEffect(() => {
    if (!settings.webglEnabled) return;
    let cancelled = false;
    let release: (() => void) | undefined;
    import('@xterm/addon-webgl').then(({ WebglAddon }) => {
      if (cancelled || !view.current) return;
      const addon = new WebglAddon();
      view.current.term.loadAddon(addon);
      release = () => { addon.dispose(); release = undefined; };
      addon.onContextLoss(release);
    }).catch(() => { /* xterm retains its DOM renderer when WebGL is unavailable. */ });
    return () => { cancelled = true; if (view.current) release?.(); };
  }, [settings.webglEnabled]);

  return <div className="flex-1 min-h-0 p-3 overflow-hidden" style={{ background: getTheme(settings.themeId).theme.background }}>
    <div className="term-surface">
      <div ref={container} className="term-host" />
      {terminal && <TerminalTools term={terminal} />}
    </div>
  </div>;
}
