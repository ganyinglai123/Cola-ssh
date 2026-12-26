import { useEffect, useRef, useState } from 'react';
import type { SearchAddon, ISearchResultChangeEvent } from '@xterm/addon-search';
import { Icon } from '../../../Icon';

export function FindBar({ search, initial, close }: { search: SearchAddon; initial: string; close: () => void }) {
  const [value, setValue] = useState(initial);
  const [sensitive, setSensitive] = useState(false);
  const [word, setWord] = useState(false);
  const [matches, setMatches] = useState<ISearchResultChangeEvent>();
  const input = useRef<HTMLInputElement>(null);

  function find(back = false, incremental = false) {
    if (!value) { search.clearDecorations(); setMatches(undefined); return; }
    const opts = { caseSensitive: sensitive, wholeWord: word, incremental, decorations: {
      matchBackground: '#614625', matchOverviewRuler: '#e4b44b',
      activeMatchBorder: '#80efb9', activeMatchColorOverviewRuler: '#65e7aa',
    }};
    if (back) search.findPrevious(value, opts);
    else search.findNext(value, opts);
  }
  useEffect(() => {
    const listener = search.onDidChangeResults(setMatches);
    input.current?.select();
    return () => { listener.dispose(); search.clearDecorations(); };
  }, [search]);
  useEffect(() => {
    const timer = window.setTimeout(() => find(false, true), 85);
    return () => clearTimeout(timer);
  }, [value, sensitive, word]);

  return <div className="terminal-find" role="search" onKeyDown={e => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Enter') { e.preventDefault(); find(e.shiftKey); }
  }}>
    <Icon name="search" size={15}/>
    <input ref={input} aria-label="搜索终端内容" placeholder="搜索终端内容" value={value} spellCheck={false}
      maxLength={512} onChange={e => setValue(e.target.value)}/>
    <small aria-live="polite">{!value || !matches ? '' : matches.resultCount === 0 ? '无结果' :
      matches.resultIndex < 0 ? '多处匹配' : (matches.resultIndex + 1) + '/' + matches.resultCount}</small>
    <button title="区分大小写" aria-pressed={sensitive} onClick={() => setSensitive(!sensitive)}>Aa</button>
    <button title="全字匹配" aria-pressed={word} onClick={() => setWord(!word)}>词</button>
    <button title="上一个匹配" onClick={() => find(true)}><Icon name="up"/></button>
    <button title="下一个匹配" onClick={() => find()}><Icon name="down"/></button>
    <button title="关闭搜索" onClick={close}><Icon name="close"/></button>
  </div>;
}
