import { decorateTerminal } from '../highlight';
import { TerminalTools } from './TerminalTools';
import { useEffect, useRef, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { terminalSettingsAtom } from '../../../stores/settings-atoms';
import { terminalSessionsAtom, type TerminalSession } from '../../../stores/terminal-atoms';
import { getTheme } from '@shared/themes';
import { cola } from '../../../lib/api';
import { confirmAction } from '../../../lib/confirm';
import { commandLine } from '../completion';
import { FindBar } from './FindBar';
import { PasteDialog, needsReview } from './PasteDialog';

const bytes = (binary: string) => Uint8Array.from(binary, char => char.charCodeAt(0));

interface View { term: Terminal; search: SearchAddon; fit: () => void; generation: number }
export default function TerminalView({ session, active, visible }: {
  session: TerminalSession; active: boolean; visible: boolean;
}) {
  const { id, generation, status } = session;
  const connected = status === 'connected';
  const [terminal, setTerminal] = useState<View>();
  const [find, setFind] = useState<string>();
  const [pasting, setPasting] = useState<string>();
  const container = useRef<HTMLDivElement>(null);
  const settings = useAtomValue(terminalSettingsAtom);
  const initial = useRef(settings);
  const setSessions = useSetAtom(terminalSessionsAtom);
  const view = useRef<View | null>(null);

  useEffect(() => {
    const element = container.current!;
    const s = initial.current;
    const term = new Terminal({
      theme: getTheme(s.themeId).theme, fontFamily: s.fontFamily, fontSize: s.fontSize,
      cursorBlink: s.cursorBlink, cursorStyle: s.cursorStyle, lineHeight: 1.2,
      scrollback: s.scrollback, allowProposedApi: true,
      allowTransparency: false, scrollOnUserInput: true,
    });
    const addon = new FitAddon();
    const search = new SearchAddon();
    term.loadAddon(addon);
    term.loadAddon(search);
    term.loadAddon(new WebLinksAddon(async (event, uri) => {
      event.preventDefault();
      if (await confirmAction({ title: '在浏览器打开链接？', icon: 'terminal', message: uri, action: '打开链接' })) {
        try { await window.cola.openUrl(uri); } catch { await confirmAction({ title: '无法打开链接', message: '请检查网址后重试。' }); }
      }
    }));
    term.open(element);
    const fit = () => { if (element.clientWidth > 30 && element.clientHeight > 30) addon.fit(); };
    view.current = { term, fit, search, generation: 0 };
    setTerminal(view.current);
    fit();
    term.onData(data => { if (!term.options.disableStdin) void cola.write(id, data); });
    term.onBinary(data => { if (!term.options.disableStdin) void cola.write(id, bytes(data)); });
    term.onResize(({ cols, rows }) => { if (!term.options.disableStdin) void cola.resize(id, cols, rows); });
    const unsubscribe = cola.onData(id, data => {
      const current = view.current?.generation;
      term.write(data, () => {
        if (current === view.current?.generation) void window.cola.sshAck(id, data.byteLength);
      });
    });
    const paste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData('text/plain');
      if (text && needsReview(text)) {
        e.preventDefault();
        e.stopPropagation();
        if (term.options.disableStdin) return;
        if (text.length > 512 * 1024) {
          void confirmAction({ title: '内容过长', message: '超过 512 KiB 的内容请通过文件传输。' });
          return;
        }
        setPasting(text);
      }
    };
    const action = (e: Event) => {
      const event = e as CustomEvent;
      const { id: target, action, value } = event.detail;
      if (target !== id) return;
      if (action === 'find') {
        setFind(term.getSelection().split(/[\r\n]/)[0].slice(0, 512));
        element.parentElement?.querySelector<HTMLInputElement>('.terminal-find input')?.select();
      } else if (action === 'focus') {
        if (!document.querySelector('dialog[open]') && element.offsetWidth) term.focus();
      } else if (action === 'clear') term.clear();
      else if (action === 'selectAll') term.selectAll();
      else if (action === 'fill') {
        if (typeof value !== 'string' || !value.trim() || needsReview(value) || commandLine(term) !== '') return;
        term.paste(value);
        term.focus();
      } else return;
      e.preventDefault();
    };
    element.addEventListener('paste', paste, true);
    window.addEventListener('cola:terminal', action);
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => {
      element.removeEventListener('paste', paste, true);
      window.removeEventListener('cola:terminal', action);
      observer.disconnect();
      unsubscribe();
      term.dispose();
      view.current = null;
    };
  }, [id]);

  useEffect(() => {
    const state = view.current!;
    state.term.options.disableStdin = !connected;
    if (!connected) { setPasting(undefined); return; }
    state.fit();
    if (state.generation && state.generation !== generation) {
      // Leaving an inactive alternate buffer restores an obsolete cursor in xterm.
      // Reset the modes, then explicitly resume after the normal buffer's cursor.
      const row = state.term.buffer.normal.cursorY + 1;
      const leaveAlt = state.term.buffer.active.type === 'alternate' ? '\x1b[?1049l' : '';
      state.term.write(leaveAlt + '\x1b[!p\x1b[0m\x1b[r\x1b[' + row + ';1H\r\n\x1b[36m── 已重新连接 · ' + new Date().toLocaleTimeString() + ' ──\x1b[0m\r\n');
    }
    state.generation = generation;
    void cola.resize(id, state.term.cols, state.term.rows);
    cola.attach(id).catch((err: Error) => {
      if (view.current === state) setSessions(prev => prev.map(session => session.id === id && session.generation === generation
        ? { ...session, status: 'error', error: err.message } : session));
    });
  }, [connected, id, generation, setSessions]);

  useEffect(() => {
    if (!active || !visible || !terminal) return;
    const frame = requestAnimationFrame(() => {
      if (document.querySelector('dialog[open]')) return;
      if (container.current?.parentElement?.querySelector('input:focus, .composer textarea:focus')) return;
      terminal.term.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [active, visible, terminal, generation]);

  useEffect(() => {
    const { term, fit } = view.current!;
    term.options.theme = getTheme(settings.themeId).theme;
    term.options.fontSize = settings.fontSize;
    term.options.fontFamily = settings.fontFamily;
    term.options.cursorStyle = settings.cursorStyle;
    term.options.cursorBlink = settings.cursorBlink;
    term.options.scrollback = settings.scrollback;
    fit();
  }, [settings]);
  useEffect(() => {
    if (settings.highlight && view.current) return decorateTerminal(view.current.term, settings.themeId);
  }, [settings.highlight, settings.themeId]);

  useEffect(() => {
    if (!settings.webglEnabled || !visible) return;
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
  }, [settings.webglEnabled, visible]);

  return <div className="flex-1 min-h-0 p-3 overflow-hidden" style={{ background: getTheme(settings.themeId).theme.background }}>
    <div className="term-surface">
      <div ref={container} className="term-host" />
      {terminal && <TerminalTools term={terminal.term} finding={find !== undefined} />}
      {terminal && find !== undefined && <FindBar search={terminal.search} initial={find}
        close={() => { setFind(undefined); terminal.term.focus(); }} />}
      {terminal && pasting && <PasteDialog name={session.name} raw={pasting} done={value => {
        setPasting(undefined);
        if (value && connected) terminal.term.paste(value);
        requestAnimationFrame(() => terminal.term.focus());
      }} />}
    </div>
  </div>;
}
