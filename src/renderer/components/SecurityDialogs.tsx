import { useEffect, useRef, useState } from 'react';
import type { SecurityAnswer, SecurityQuestion } from '@shared/types/security';
import { endpointLabel, userError } from '@shared/connection';
import { Icon } from '../Icon';

function Challenge({ q }: { q: SecurityQuestion }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const identity = q.kind === 'identity';
  const changed = identity && !!q.previous;
  async function answer(choice: SecurityAnswer['choice'], values?: string[]) {
    if (busy) return;
    setBusy(true);
    try { await window.cola.answer({ id: q.id, choice, values }); }
    catch (err) { setError(userError(err)); setBusy(false); }
  }
  return <dialog className="connection-dialog security-dialog" aria-labelledby="security-title" ref={dialog}
    onCancel={e => { e.preventDefault(); answer('reject'); }}>
    <form onSubmit={e => {
      e.preventDefault();
      if (identity) return;
      const data = new FormData(e.currentTarget);
      void answer('submit', q.fields.map((_, i) => String(data.get('answer' + i) || '')));
    }}>
      <h2 id="security-title" className={'confirm-title' + (changed ? ' danger-text' : '')}>
        <Icon name={changed ? 'warning' : identity ? 'shield' : 'lock'} size={21} />
        {identity ? changed ? '主机指纹已变更，已阻止连接' : '验证服务器身份' : '登录验证'}
      </h2>
      <div><strong className="block truncate">{q.name}</strong>
        <code className="muted break-all">{q.username}@{endpointLabel(q.host, q.port)}</code>
      </div>
      {identity ? <>
        {changed && <div className="fingerprint old">原指纹<code>{q.previous}</code></div>}
        <div className="fingerprint">{changed ? '当前指纹' : '主机指纹'} · {q.algorithm}
          <code>{q.fingerprint}</code>
        </div>
        <p className="muted leading-relaxed">{changed ? '可能是服务器重装或连接被拦截。请先向管理员核实，再到「设置 → 安全」移除原指纹。' :
          '首次连接这台服务器，请通过可信渠道核对指纹。保存后，每次连接都会自动核对。'}</p>
      </> : <>
        <p className="muted break-words">{q.message}</p>
        {q.fields.map((field,i) => <label key={i}>{field.label}
          {field.type === 'key' ? <textarea name={'answer' + i} rows={4} spellCheck={false} required maxLength={131072} /> :
            <input type={field.type} name={'answer' + i} autoComplete="off" spellCheck={false} required={!field.optional} maxLength={4096} />}
        </label>)}
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => answer('reject')}>{changed ? '返回' : '取消'}</button>
        {identity ? !changed && <>
          <button type="button" className="btn" disabled={busy} onClick={() => answer('once')}>仅信任本次</button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => answer('trust')}>信任并保存</button>
        </> : <button className="btn primary" disabled={busy} type="submit">继续登录</button>}
      </div>
    </form>
  </dialog>;
}

export function SecurityDialogs() {
  const [questions, setQuestions] = useState<SecurityQuestion[]>([]);
  useEffect(() => {
    const off = window.cola.onQuestion(q => setQuestions(list => [...list, q]));
    const dismiss = window.cola.onDismiss(id => setQuestions(list => list.filter(q => q.id !== id)));
    return () => { off(); dismiss(); };
  }, []);
  const current = questions[0];
  return current ? <Challenge q={current} key={current.id}/> : null;
}
