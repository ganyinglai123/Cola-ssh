import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../Icon';

export function needsReview(text: string) {
  return /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(text) || text.length > 2048;
}

function sanitize(text: string) {
  return text.replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/[\p{Cc}\p{Cf}]/gu, v => v === '\n' ? v : v === '\t' ? '    ' : '')
    .replace(/\n+$/, '');
}

export function PasteDialog({ raw, name, done }: { raw: string; name: string; done: (value?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(sanitize(raw));
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const clean = sanitize(value);
  const lines = clean.split('\n');
  return <dialog ref={ref} className="connection-dialog paste-dialog" aria-label="检查粘贴内容"
    onCancel={e => { e.preventDefault(); done(); }}>
    <div className="grid gap-3">
      <h2 className="confirm-title"><Icon name="terminal" size={20}/>检查粘贴内容</h2>
      <p className="truncate">目标终端 · {name}</p>
      <textarea rows={8} value={value} aria-label="粘贴内容" spellCheck={false} onChange={e => setValue(e.target.value)} />
      <p className="muted text-xs">{lines.length} 行 · {clean.length} 字符。粘贴前会移除末尾换行和不可见控制字符，制表符会转为空格。</p>
      {lines.length > 1 && <p className="text-[13px] text-warning">多行粘贴可能立即执行前面的命令。请逐行检查，或合并为一行再填入。</p>}
      <div className="dialog-actions">
        <button className="btn mr-auto" onClick={() => done()}>取消</button>
        {lines.length > 1 && <button className="btn" onClick={() => done(lines.join(' '))}>合并为一行</button>}
        <button className="btn primary" disabled={!clean.trim()} onClick={() => done(clean)}>
          {lines.length > 1 ? '确认多行粘贴' : '填入终端'}
        </button>
      </div>
    </div>
  </dialog>;
}
