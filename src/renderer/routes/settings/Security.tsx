import { useEffect, useRef, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import type { TrustedHost, VaultStatus } from '@shared/types/security';
import { endpointLabel, userError } from '@shared/connection';
import { connectionsAtom } from '../../stores/connection-atoms';
import { maskAtom } from '../terminal/open-session';
import { confirmAction } from '../../lib/confirm';
import { Icon } from '../../Icon';

export function Security({ legacyNotice }: { legacyNotice?: boolean }) {
  const [open, setOpen] = useState(false);
  const [hosts, setHosts] = useState<TrustedHost[]>([]);
  const [vault, setVault] = useState<VaultStatus>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const masked = useAtomValue(maskAtom);
  const setConnections = useSetAtom(connectionsAtom);
  const dialog = useRef<HTMLDialogElement>(null);
  async function refresh() {
    const [status, list] = await Promise.all([window.cola.vaultStatus(), window.cola.trustedHosts()]);
    setVault(status);
    setHosts(list);
  }
  useEffect(() => {
    if (!open) return;
    const el = dialog.current!;
    el.showModal();
    setSearch('');
    setError('');
    refresh().catch(e => setError(userError(e)));
    return () => el.close();
  }, [open]);

  async function forget(host: TrustedHost) {
    if (!await confirmAction({
      title: '移除已信任的指纹？', message: (masked ? '该主机' : endpointLabel(host.host, host.port)) +
        ' 下次连接时需要重新核对指纹。当前已建立的会话不受影响。', warning: '请先通过独立渠道核实服务器身份。', icon: 'trash', action: '移除指纹',
    })) return;
    try {
      setError('');
      await window.cola.forgetHost(host);
      await refresh();
    } catch (e) { setError(userError(e)); }
  }

  async function migrate() {
    if (!await confirmAction({ title: '加密旧版凭据？', icon: 'settings', action: '开始加密',
      message: '升级后，凭据只能由本机当前系统账户解锁。旧版应用将无法使用这些凭据。请确认另有安全备份。' })) return;
    setBusy(true);
    try {
      setError('');
      setConnections(await window.cola.migratePasswords());
      await refresh();
    } catch (e) { setError(userError(e)); }
    finally { setBusy(false); }
  }
  const filtered = hosts.filter(h => endpointLabel(h.host, h.port).includes(search.trim().toLowerCase()));
  const button = <button className="btn" onClick={() => setOpen(true)}><Icon name="shield" />安全</button>;
  return <>
    {legacyNotice === undefined ? button : legacyNotice && <div className="legacy-notice">
      <Icon name="shield" />旧版连接中有未加密的凭据，请先迁移或重新填写。{button}</div>}
    {open && <dialog className="connection-dialog vault" aria-label="安全设置" ref={dialog}
      onCancel={e => { e.preventDefault(); if (!busy) setOpen(false); }}>
      <div className="flex items-center justify-between"><h2 className="confirm-title"><Icon name="shield" size={21} />安全设置</h2>
        <button className="btn icon" aria-label="关闭" onClick={() => setOpen(false)} disabled={busy}><Icon name="close" /></button>
      </div>
      <h3>本机凭据</h3>
      {vault && <div className="muted leading-relaxed">
        {vault.available ? '系统加密可用' : '系统加密暂不可用，请解锁系统凭据存储，或改为每次登录时填写。'}
        {vault.available && ' · 已保护 ' + vault.protectedCount + ' 条连接'}
        {!!vault.legacyCount && <p className="mt-2 flex items-center justify-between">
          旧版有 {vault.legacyCount} 条连接的凭据仍以明文保存
          <button className="btn primary" disabled={busy || !vault.available} onClick={migrate}>{busy ? '正在加密…' : '迁移并加密'}</button>
        </p>}
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      <h3>已信任的主机 · {hosts.length}</h3>
      {hosts.length > 5 && <input type="search" placeholder="筛选主机和端口" value={search} onChange={e => setSearch(e.target.value)} />}
      {filtered.map(h => <div className="known-host" key={endpointLabel(h.host, h.port)}>
        <div className="flex justify-between items-center"><strong className="truncate">{masked ? '••••••••' : endpointLabel(h.host, h.port)}</strong>
          <button className="btn danger" onClick={() => forget(h)}>移除</button>
        </div>
        <code className="block break-all">{h.fingerprint}</code>
        <small className="muted">{h.algorithm} · 上次验证 {new Date(h.lastSeen).toLocaleString()}</small>
      </div>)}
      {!filtered.length && <p className="muted">{hosts.length ? '没有匹配的主机' : '首次连接时选择「信任并保存」，指纹会显示在这里。'}</p>}
    </dialog>}
  </>;
}
