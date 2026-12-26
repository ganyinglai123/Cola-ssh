import { confirmAction } from '../../lib/confirm';
import { useEffect, useRef, useState } from 'react';
import { providers, type AIDraft, type AISettings } from '@shared/types/ai';
import { Icon } from '../../Icon';

const blank: AISettings = {
  provider: 'openai', model: providers.openai.model, baseURL: providers.openai.baseURL,
  noKey: false, configured: false, source: 'none',
};

export function AIConfig({ onSaved }: { onSaved?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState<AISettings>(blank);
  const [draft, setDraft] = useState<AIDraft>({ ...blank, apiKey: '' });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [persisted, setPersisted] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const sameEndpoint = draft.provider === saved.provider &&
    draft.baseURL.trim().replace(/\/+$/, '') === saved.baseURL;
  const reuse = sameEndpoint && saved.source !== 'none';
  const update = (changes: Partial<AIDraft>) => {
    setDraft(prev => ({ ...prev, ...changes }));
    setError('');
    setNotice('');
  };

  useEffect(() => {
    const changed = () => setPersisted(false);
    window.addEventListener('cola:ai-changed', changed);
    return () => window.removeEventListener('cola:ai-changed', changed);
  }, []);

  async function run(action: 'load' | 'save' | 'test' | 'reset') {
    if (busy) return;
    setError('');
    setNotice('');
    setBusy(action);
    try {
      if (action === 'test') {
        await window.cola.testAISettings(draft);
        setNotice('模型已回复，连接正常。');
        return;
      }
      const next = action === 'load' ? await window.cola.getAISettings() :
        action === 'reset' ? await window.cola.resetAISettings() : await window.cola.saveAISettings(draft);
      setSaved(next);
      setDraft({ provider: next.provider, model: next.model, baseURL: next.baseURL, noKey: next.noKey, stream: next.stream, apiKey: '' });
      if (action !== 'load') {
        window.dispatchEvent(new Event('cola:ai-changed'));
        onSaved?.();
        if (action === 'save') {
          setPersisted(true);
          ref.current?.close();
        } else setNotice('已清除本机配置，恢复环境变量设置。');
      }
    } catch (err) {
      setError((err as Error).message.replace(/^Error invoking remote method .*?: Error: /, ''));
    } finally { setBusy(''); }
  }

  return <>
    <button className="btn" onClick={() => {
      setUnsupported(!window.cola.getAISettings);
      ref.current?.showModal();
      if (typeof window.cola.getAISettings === 'function') run('load');
    }}><Icon name="settings" />配置 AI 助手</button>
    {persisted && <span role="status" className="text-xs muted">已保存</span>}
    <dialog className="connection-dialog ai-dialog" ref={ref} aria-label="AI 助手配置"
      onClose={() => { setDraft({ ...blank, apiKey: '' }); setError(''); setNotice(''); }}
      onCancel={e => { if (busy) e.preventDefault(); }}>
      <form onSubmit={e => { e.preventDefault(); run('save'); }}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">AI 助手配置</h2>
          <button className="btn icon" type="button" aria-label="关闭配置" disabled={!!busy} onClick={() => ref.current?.close()}><Icon name="close" size={19} /></button>
        </div>
        {unsupported ? <p>当前窗口运行的是旧版主程序。请在结束 SSH 会话后重新打开新版应用。</p> : <>
          <label>服务类型
            <select aria-label="服务类型" className="field" disabled={!!busy} value={draft.provider} onChange={e => {
              const provider = e.target.value as AIDraft['provider'];
              const defaults = provider === saved.provider ? saved : providers[provider];
              update({ provider, baseURL: defaults.baseURL, model: defaults.model, apiKey: '', noKey: provider === saved.provider && saved.noKey });
            }}>
              <option value="openai">OpenAI 兼容（含自定义服务）</option>
              <option value="responses">OpenAI Responses</option>
              <option value="anthropic">Anthropic</option>
            </select>
          </label>
          <label>接口地址（Base URL）
            <input type="url" required spellCheck={false} value={draft.baseURL} disabled={!!busy}
              onChange={e => update({ baseURL: e.target.value, apiKey: '' })} placeholder={providers[draft.provider].baseURL} />
          </label>
          <label>模型名称
            <input required spellCheck={false} value={draft.model} disabled={!!busy} onChange={e => update({ model: e.target.value })} placeholder={providers[draft.provider].model} />
          </label>
          <label className="no-key">
            <input type="checkbox" checked={draft.stream !== false} disabled={!!busy} onChange={e => update({ stream: e.target.checked })} />
            流式显示回复
          </label>
          {draft.provider !== 'anthropic' && <label className="no-key">
            <input type="checkbox" checked={draft.noKey} disabled={!!busy} onChange={e => update({ noKey: e.target.checked, apiKey: '' })} />
            自定义服务无需密钥
          </label>}
          {!draft.noKey && <label>API Key
            <input type="password" autoComplete="new-password" value={draft.apiKey} disabled={!!busy}
              onChange={e => update({ apiKey: e.target.value })}
              placeholder={!reuse ? '输入此接口的密钥' : saved.source === 'saved' ? '已保存，留空保留原密钥' : '已读取环境变量，留空继续使用'} />
          </label>}
          <p className="text-xs muted">密钥用系统加密保存。测试仅发送简短问题，可能产生少量费用。</p>
          {error && <p role="alert" className="error">{error}</p>}
          {notice && <p role="status" className="ai-success">{notice}</p>}
          <div className="flex items-center gap-2">
            <button type="button" className="btn danger mr-auto" disabled={!!busy} onClick={async () => {
              if (await confirmAction({ title: '重置 AI 配置？', icon: 'settings', message: '将清除本机保存的接口和密钥，恢复使用环境变量。', action: '确认重置' })) run('reset');
            }}>重置</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => run('test')}>{busy === 'test' ? '测试中…' : '测试连接'}</button>
            <button type="submit" disabled={!!busy} className="btn primary">{busy === 'save' ? '保存中…' : '保存配置'}</button>
          </div>
        </>}
      </form>
    </dialog>
  </>;
}
