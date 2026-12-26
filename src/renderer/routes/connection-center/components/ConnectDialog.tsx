import { useEffect, useRef, useState } from 'react';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import { sameTarget, userError } from '@shared/connection';
import { confirmAction } from '../../../lib/confirm';
import { Icon } from '../../../Icon';

interface Props {
  config?: SSHConnectionConfig;
  groups: string[];
  defaultGroup?: string;
  initial?: Partial<SSHConnectionConfig>;
  onSave: (config: SSHConnectionConfig, connect: boolean) => Promise<void>;
  onClose: () => void;
}

export function ConnectDialog({ config, initial, groups, defaultGroup, onSave, onClose }: Props) {
  const seed = config || initial;
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef<HTMLTextAreaElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [auth, setAuth] = useState(seed?.authMethod ?? 'password');
  const [proxy, setProxy] = useState(seed?.proxy?.type ?? 'none');
  const [remember, setRemember] = useState(true);
  const [color, setColor] = useState(seed?.color);
  const [advanced, setAdvanced] = useState(!!seed?.proxy);
  const saved = config?.saved;
  const hasSecrets = !!(saved?.password || saved?.privateKey || saved?.proxyPassword || saved?.passphrase);
  const hint = '已加密保存，留空沿用';
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? '');
    const connect = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'save';
    try {
      const input: SSHConnectionConfig = {
        id: config?.id ?? '', revision: config?.revision,
        name: field('name').trim(), group: field('group').trim() || undefined, host: field('host').trim(),
        username: field('username').trim(), port: Number(field('port')), authMethod: auth,
        password: auth === 'password' ? field('password') : undefined,
        privateKey: auth === 'key' ? field('privateKey').trim() : undefined,
        passphrase: auth === 'key' ? field('passphrase') : undefined,
        remember, color,
        proxy: proxy === 'socks4' || proxy === 'socks5' ? {
          type: proxy, host: field('proxyHost').trim(), port: Number(field('proxyPort')),
          username: field('proxyUser').trim() || undefined, password: proxy === 'socks5' ? field('proxyPassword') : undefined,
        } : undefined,
      };
      if (config && hasSecrets && (!remember || !sameTarget(config, input))) {
        const ok = await confirmAction({ title: '替换原连接的认证信息？', message: '更换认证方式、目标、用户或代理，或关闭凭据保存后，原有的密码和私钥会从此连接中移除。', action: '继续保存', icon: 'settings' });
        if (!ok) return;
      }
      setSaving(true);
      await onSave(input, connect);
    } catch (err) {
      setError(userError(err));
      setSaving(false);
      requestAnimationFrame(() => dialog.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' }));
    }
  }

  async function readKey(file: File) {
    try {
      if (file.size > 131072) throw new Error('密钥文件过大，请选择 PEM 或 OpenSSH 格式的私钥');
      const text = await file.text();
      if (!/^-----BEGIN [\w ]*PRIVATE KEY-----/m.test(text)) throw new Error('请选择 PEM 或 OpenSSH 格式的私钥文件');
      if (key.current) key.current.value = text;
      setError('');
    } catch (err) { setError(userError(err)); }
  }

  return <dialog ref={dialog} className="connection-dialog host-form" aria-labelledby="connection-title"
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <form onSubmit={submit} autoComplete="off">
      <div className="flex items-center justify-between">
        <h2 id="connection-title" className="text-lg font-semibold">{config ? '编辑' : '新建'} SSH 连接</h2>
        <button className="btn icon" aria-label="关闭" type="button" disabled={saving} onClick={onClose}><Icon name="close" size={19} /></button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label>连接名称<input name="name" defaultValue={seed?.name} placeholder="例如，开发服务器" maxLength={160} required /></label>
        <label>主机分组<input name="group" list="groups" placeholder="选择或输入新分组" defaultValue={seed?.group ?? defaultGroup} /></label>
        <datalist id="groups">{groups.map(group => <option key={group} value={group} />)}</datalist>
      </div>
      <div className="grid grid-cols-[1fr_94px] gap-3">
        <label>主机地址<input name="host" defaultValue={seed?.host} placeholder="IP 地址或域名" required spellCheck={false} /></label>
        <label>端口<input name="port" type="number" min="1" max="65535" defaultValue={seed?.port ?? 22} required /></label>
      </div>
      <div className="grid grid-cols-[3fr_5fr] gap-3 items-end">
        <label>用户名<input name="username" defaultValue={seed?.username ?? 'root'} required spellCheck={false} /></label>
        <fieldset><legend>认证方式</legend>
          <div className="auth-options">
            {(['password', 'key', 'agent'] as const).map((method, i) => (
              <button key={method} type="button" onClick={() => setAuth(method)} aria-pressed={auth === method}>
                {['密码', '私钥', 'SSH Agent'][i]}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div hidden={auth !== 'password'}>
        <label>密码<input type="password" name="password" autoComplete="off"
          placeholder={remember && saved?.password && !saved.legacy ? hint : '留空时，每次登录询问'} /></label>
      </div>
      <div hidden={auth !== 'key'} className="space-y-3">
        <div>
          <div className="flex justify-between items-center">
            <label htmlFor="host-key">私钥内容</label>
            <label className="key-file"><Icon name="upload" size={14} />从文件读取
              <input hidden type="file" onChange={e => {
                const f = e.target.files?.[0];
                if (f) readKey(f);
                e.target.value = '';
              }} />
            </label>
          </div>
          <textarea name="privateKey" ref={key} id="host-key" rows={3} spellCheck={false}
            placeholder={remember && saved?.privateKey && !saved.legacy ? hint : '粘贴私钥，或连接时再输入'} />
        </div>
        <label>私钥口令（选填）<input name="passphrase" type="password" placeholder={remember && saved?.passphrase && !saved.legacy ? hint : ''} autoComplete="off" /></label>
      </div>
      {auth === 'agent' && <p className="muted text-xs">通过本机 SSH Agent 认证，Windows 也可使用 Pageant。</p>}
      {(auth !== 'agent' || proxy === 'socks5') && <label className="checkline">
        <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/>
        使用系统加密保存凭据
      </label>}
      {!remember && <p className="muted text-xs">仅保存主机信息。填写的凭据只在「保存并连接」时使用一次。</p>}
      {saved?.legacy && <p className="error">旧版凭据尚未加密。请在安全设置中迁移，或重新填写。</p>}
      <button type="button" className="flex items-center gap-1 text-[13px] muted w-fit" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
        <Icon name={advanced ? 'down' : 'arrow'} size={15} />代理与主机颜色{!advanced && proxy !== 'none' && ' · ' + proxy.toUpperCase()}
      </button>
      <div hidden={!advanced} className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <select aria-label="代理类型" className="field !mt-0 !w-40" value={proxy} onChange={e => setProxy(e.target.value)}>
            <option value="none">直连</option><option value="socks5">SOCKS5</option><option value="socks4">SOCKS4</option>
          </select>
          <div className="host-colors">
            {['', '#66b4ff','#b09bf4','#efc16c','#ff8e8e','#75dda8'].map((v,i) =>
              <button type="button" key={i} aria-label={['默认颜色','蓝色','紫色','黄色','红色','绿色'][i]} onClick={() => setColor(v || undefined)}
                aria-pressed={(color || '') === v} style={{background: v || 'var(--line)'}}/>)}
          </div>
        </div>
        {proxy !== 'none' && <div className="grid grid-cols-2 gap-3">
          <label>代理地址<input name="proxyHost" required={advanced} defaultValue={seed?.proxy?.host}/></label>
          <label>代理端口<input name="proxyPort" type="number" required={advanced} min={1} max={65535} defaultValue={seed?.proxy?.port || 1080}/></label>
          <label>代理用户（选填）<input name="proxyUser" defaultValue={seed?.proxy?.username}/></label>
          {proxy === 'socks5' && <label>代理密码<input name="proxyPassword" type="password" placeholder={remember && saved?.proxyPassword ? hint : ''}/></label>}
        </div>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="btn mr-auto" disabled={saving} onClick={onClose}>取消</button>
        <button className="btn" type="submit" value="save" disabled={saving}>仅保存</button>
        <button className="btn primary" type="submit" value="connect" disabled={saving}>{saving ? '保存中…' : '保存并连接'}</button>
      </div>
    </form>
  </dialog>;
}
