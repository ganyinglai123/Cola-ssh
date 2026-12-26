import { useEffect, useRef, useState } from 'react';
import { useAtomValue } from 'jotai';
import type { Terminal } from '@xterm/xterm';
import { candidates, commandLine, completionEnabled } from '../completion';
import { Icon } from '../../../Icon';
import { Chat } from '../../ai-chat/Chat';

type Position = { left: number; top: number };
type Menu = Position & { line: string; items: ReturnType<typeof candidates>; index: number };

function anchor(term: Terminal, x: number, y: number, width: number, height: number) {
  const screen = term.element!.querySelector('.xterm-screen')!;
  const row = screen.clientHeight / term.rows;
  const below = row * (y + 1) + 5;
  return {
    left: Math.max(0, Math.min(screen.clientWidth - width, screen.clientWidth * x / term.cols)),
    top: below + height <= screen.clientHeight ? below : Math.max(0, row * y - height - 5),
  };
}

export function TerminalTools({ term, finding }: { term: Terminal; finding: boolean }) {
  const enabled = useAtomValue(completionEnabled);
  const [point, setPoint] = useState<Position>();
  const [query, setQuery] = useState<{ selection: string; key: number }>();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<Menu>();
  const panel = useRef<HTMLElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); term.focus(); };

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus();
  }, [open, query]);

  useEffect(() => {
    const position = () => {
      const end = term.getSelectionPosition()?.end;
      const y = end ? end.y - term.buffer.active.viewportY : -1;
      setPoint(end && y >= 0 && y < term.rows ? anchor(term, end.x, y, 94, 34) : undefined);
    };
    const events = [term.onSelectionChange(position), term.onResize(position), term.onScroll(position)];
    return () => events.forEach(event => event.dispose());
  }, [term]);

  const accept = (state: Menu, index: number) => {
    if (commandLine(term) === state.line) term.paste(state.items[index].suffix);
    term.focus();
  };

  useEffect(() => {
    if (!enabled) return;
    let current: Menu | undefined;
    let pending = false;
    let timer: number;
    const dismiss = () => {
      pending = false;
      clearTimeout(timer);
      if (current) setMenu(current = undefined);
    };
    const show = () => {
      if (!pending || term.textarea !== document.activeElement || term.hasSelection()) return;
      const b = term.buffer.active;
      const line = commandLine(term);
      if (!line || b.viewportY !== b.baseY) return;
      const items = candidates(line);
      if (!items.length) return;
      const pos = anchor(term, b.cursorX, b.cursorY, 340, 42 + Math.min(items.length, 5) * 31);
      setMenu(current = { ...pos, line, items, index: 0 });
    };
    const events = [
      term.onData(data => {
        dismiss();
        pending = /^[a-zA-Z0-9 -]$/.test(data) || data === '\x7f';
      }),
      term.onWriteParsed(() => {
        if (current && commandLine(term) !== current.line) dismiss();
        if (!pending || current) return;
        clearTimeout(timer);
        timer = window.setTimeout(show, 65);
      }),
      term.onSelectionChange(dismiss), term.onScroll(dismiss), term.onResize(dismiss),
      term.buffer.onBufferChange(dismiss),
    ];
    term.textarea?.addEventListener('blur', dismiss);
    term.attachCustomKeyEventHandler(e => {
      if (e.type !== 'keydown' || !current || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return true;
      if (commandLine(term) !== current.line) { dismiss(); return true; }
      if (!['ArrowUp', 'ArrowDown', 'Tab', 'Escape'].includes(e.key)) return true;
      e.preventDefault();
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const length = current.items.length;
        const index = (current.index + (e.key === 'ArrowDown' ? 1 : -1) + length) % length;
        setMenu(current = { ...current, index });
      } else {
        const previous = current;
        dismiss();
        if (e.key === 'Tab') accept(previous, previous.index);
      }
      return false;
    });
    return () => {
      dismiss();
      events.forEach(event => event.dispose());
      term.textarea?.removeEventListener('blur', dismiss);
      term.attachCustomKeyEventHandler(() => true);
    };
  }, [term, enabled]);

  useEffect(() => {
    if (menu) options.current?.children[menu.index]?.scrollIntoView({ block: 'nearest' });
  }, [menu]);

  return <>
    {menu && <div className="cmd-popup" style={{ left: menu.left, top: menu.top }}>
      <div role="listbox" ref={options} aria-label="命令提示">
        {menu.items.map((item, index) => <button key={item.word} role="option" aria-selected={menu.index === index}
          onMouseDown={e => e.preventDefault()} onClick={() => accept(menu, index)}>
          <code>{item.word}</code><span>{item.description}</span>
        </button>)}
      </div>
      <footer>↑ ↓ 选择　 Tab 补全　 Esc 关闭</footer>
    </div>}
    {point && !finding && <button className="btn ask-selection" style={point} onMouseDown={e => e.preventDefault()}
      onClick={() => {
        const selection = term.getSelection();
        if (!selection.trim()) return;
        term.clearSelection();
        setQuery(prev => ({ selection, key: (prev?.key || 0) + 1 }));
        setOpen(true);
      }}><Icon name="ai" />问 AI</button>}
    {query && <>
      {!open && !point && <button className="btn resume-ai" onClick={() => setOpen(true)}><Icon name="ai" />继续提问</button>}
      <aside ref={panel} hidden={!open} className="terminal-chat" aria-label="终端助手">
        <Chat key={query.key} context={{ selection: query.selection, close, fill: command => {
          if (commandLine(term) !== '') return false;
          term.paste(command);
          close();
          return true;
        } }} />
      </aside>
    </>}
  </>;
}
