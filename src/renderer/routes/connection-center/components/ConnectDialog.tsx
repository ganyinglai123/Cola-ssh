import { useEffect, useRef, useState } from 'react';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import { Icon } from '../../../Icon';

interface Props {
  config?: SSHConnectionConfig;
  groups: string[];
  defaultGroup?: string;
  onSave: (config: SSHConnectionConfig, connect: boolean) => Promise<void>;
  onClose: () => void;
}

export function ConnectDialog({ config, groups, defaultGroup, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [auth, setAuth] = useState(config?.authMethod ?? 'password');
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
    setSaving(true);
    try {
      await onSave({
        ...config, id: config?.id ?? crypto.randomUUID(),
        name: field('name').trim(), group: field('group').trim() || undefined, host: field('host').trim(),
        username: field('username').trim(), port: Number(field('port')), authMethod: auth,
        password: auth === 'password' ? field('password') : undefined,
        privateKey: auth === 'key' ? field('privateKey') : undefined,
        passphrase: auth === 'key' ? field('passphrase') : undefined,
      }, connect);
    } catch (err) {
      setError((err as Error).message.replace(/^Error invoking remote method .*?: Error: /, ''));
      setSaving(false);
    }
  }

  return <dialog ref={dialog} className="connection-dialog" aria-labelledby="connection-title"
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <form onSubmit={submit}>
      <div className="flex items-center justify-between">
        <h2 id="connection-title" className="text-lg font-semibold">{config ? '编辑' : '新建'} SSH 连接</h2>
        <button className="btn icon" aria-label="关闭" type="button" disabled={saving} onClick={onClose}><Icon name="close" size={19} /></button>
      </div>
      <label>连接名称<input name="name" defaultValue={config?.name} placeholder="例如，开发服务器" required /></label>
      <div className="grid grid-cols-[1fr_104px] gap-3">
        <label>主机地址<input name="host" defaultValue={config?.host} placeholder="IP 地址或域名" required spellCheck={false} /></label>
        <label>端口<input name="port" type="number" min="1" max="65535" defaultValue={config?.port ?? 22} required /></label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label>用户名<input name="username" defaultValue={config?.username ?? 'root'} required spellCheck={false} /></label>
        <label>主机分组<input name="group" list="groups" placeholder="选择或输入新分组" defaultValue={config ? config.group : defaultGroup} /></label>
        <datalist id="groups">{groups.map(group => <option key={group} value={group} />)}</datalist>
      </div>
      <fieldset><legend>认证方式</legend>
        <div className="auth-options">
          {(['password', 'key', 'agent'] as const).map((method, i) => (
            <button key={method} type="button" onClick={() => setAuth(method)} aria-pressed={auth === method}>
              {['密码', '私钥', 'SSH Agent'][i]}
            </button>
          ))}
        </div>
      </fieldset>
      <div hidden={auth !== 'password'}>
        <label>密码<input type="password" name="password" defaultValue={config?.password} autoComplete="off" /></label>
      </div>
      <div hidden={auth !== 'key'} className="space-y-3">
        <label>私钥内容<textarea name="privateKey" defaultValue={config?.privateKey} required={auth === 'key'} rows={3} spellCheck={false} placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" /></label>
        <label>私钥口令（选填）<input name="passphrase" type="password" defaultValue={config?.passphrase} autoComplete="off" /></label>
      </div>
      {auth !== 'agent' && <p className="muted text-xs">认证信息会以明文保存在本机数据库中。</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button type="button" className="btn mr-auto" disabled={saving} onClick={onClose}>取消</button>
        <button className="btn" type="submit" value="save" disabled={saving}>仅保存</button>
        <button className="btn primary" type="submit" value="connect" disabled={saving}>{saving ? '保存中…' : '保存并连接'}</button>
      </div>
    </form>
  </dialog>;
}
