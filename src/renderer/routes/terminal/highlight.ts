import type { IBufferLine, IMarker, Terminal } from '@xterm/xterm';

// Decorations only affect presentation. The PTY byte stream, copy buffer and ANSI state stay intact.
const dark = {
  good: '#82dba2', link: '#83baff', address: '#64d9df', warning: '#f5c46e',
  danger: '#ff858d', label: '#beabff',
};
const light = {
  good: '#147541', link: '#155cba', address: '#006b74', warning: '#895600',
  danger: '#b32230', label: '#6942a5',
};
type Role = keyof typeof dark;
export const highlightPalette = (id: string) => id === 'light' ? light : dark;
type Span = { start: number; end: number; role: Role };

export function highlights(text: string) {
  const spans: Span[] = [];
  const paint = (start: number, value: string, role: Role) => {
    const end = start + value.length;
    if (value && !spans.some(s => start < s.end && end > s.start)) spans.push({ start, end, role });
  };
  const prompt = /^([\w.-]+@[\w.-]+)(:)([^#$\r\n]*)([#$])(?=\s|$)/.exec(text);
  if (prompt) {
    paint(0, prompt[1], 'good');
    paint(prompt[1].length + 1, prompt[3], 'link');
    paint(prompt[0].length - 1, prompt[4], prompt[4] === '#' ? 'warning' : 'good');
    return spans;
  }
  const metric = /\b(System load|Usage of [^:]{1,80}|Memory usage|Swap usage|Temperature|Processes|Users logged in|IPv[46] address for [^: ]+):\s+([^\s]+)/gi;
  for (const match of text.matchAll(metric)) {
    const [, label, value] = match;
    const start = match.index + match[0].length - value.length;
    const load = value.endsWith('%') ? parseFloat(value) : 0;
    paint(match.index, label + ':', 'label');
    paint(start, value, /^IPv/i.test(label) ? 'address' : load >= 90 ? 'danger' : load >= 75 ? 'warning' : 'good');
  }
  for (const match of text.matchAll(/https?:\/\/[^\s<>"']+|\b(?:\d{1,3}\.){3}\d{1,3}\b|\b(?:[\da-f]{1,4}:){2,7}[\da-f:]*:[\da-f]+\b|\b(?:error|fatal|failed|failure|denied|warning|warn|success|successful|passed|ok)\b|\b\d+ (?:additional )?(?:security )?updates?\b|\*+ System restart required \*+|\bLast login:|\bWelcome to [^\r\n(]+/gi)) {
    const value = match[0];
    const role: Role = /^https?:/i.test(value) ? 'link'
      : /^(error|fatal|failed|failure|denied|\*)/i.test(value) ? 'danger'
      : /^(warn|\d+ )/i.test(value) ? 'warning'
      : /^(?:success|passed|ok|welcome)/i.test(value) ? 'good'
      : /^Last login/i.test(value) ? 'label' : 'address';
    paint(match.index, value, role);
    if (spans.length >= 32) break;
  }
  return spans;
}

// String offsets and terminal columns differ for CJK, emoji and combining marks.
function ranges(line: IBufferLine, text: string, cols: number) {
  const matches = highlights(text);
  if (!matches.length) return [];
  const runs: Span[] = [];
  const cell = line.getCell(0);
  let offset = 0;
  let index = 0;
  matches.sort((a, b) => a.start - b.start);
  for (let x = 0; x < cols && index < matches.length; x++) {
    const current = line.getCell(x, cell);
    if (!current || !current.getWidth()) continue;
    const span = matches[index];
    if (offset >= span.start && current.isAttributeDefault()) {
      const last = runs.at(-1);
      if (last?.end === x && last.role === span.role) last.end += current.getWidth();
      else runs.push({ start: x, end: x + current.getWidth(), role: span.role });
    }
    offset += current.getChars().length || 1;
    if (offset >= span.end) index++;
  }
  return runs;
}

export function decorateTerminal(term: Terminal, themeId: string) {
  const palette = highlightPalette(themeId);
  const marked = new Map<number, { marker: IMarker; key: string }>();
  let frame = 0;
  const clear = () => {
    for (const { marker } of marked.values()) marker.dispose();
    marked.clear();
  };
  const render = () => {
    frame = 0;
    const buffer = term.buffer.active;
    if (buffer.type !== 'normal') return clear();
    const first = buffer.viewportY;
    const last = first + term.rows;
    for (const [row, entry] of marked) {
      if (row < first || row >= last || entry.marker.line !== row || entry.marker.isDisposed) {
        entry.marker.dispose();
        marked.delete(row);
      }
    }
    for (let row = first; row < last; row++) {
      const line = buffer.getLine(row);
      if (!line) continue;
      const runs = ranges(line, line.translateToString(true), term.cols);
      const key = runs.map(r => r.start + '-' + r.end + r.role).join(',');
      const previous = marked.get(row);
      if (previous?.key === key) continue;
      previous?.marker.dispose();
      marked.delete(row);
      if (!runs.length) continue;
      const marker = term.registerMarker(row - buffer.baseY - buffer.cursorY);
      if (!marker) continue;
      marked.set(row, { marker, key });
      for (const { start, end, role } of runs) {
        term.registerDecoration({ marker, x: start, width: end - start, foregroundColor: palette[role] });
      }
    }
  };
  const schedule = () => { frame ||= requestAnimationFrame(render); };
  const listeners = [
    term.onWriteParsed(schedule), term.onResize(schedule), term.onScroll(schedule),
    term.buffer.onBufferChange(() => { clear(); schedule(); }),
  ];
  schedule();
  return () => {
    cancelAnimationFrame(frame);
    for (const listener of listeners) listener.dispose();
    clear();
  };
}
