import { atomWithStorage } from 'jotai/utils';
import { useStore } from 'jotai';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import type { LoginSecrets } from '@shared/types/security';
import { sameTarget, userError } from '@shared/connection';
import { activeConnectionIdAtom, connectionsAtom } from '../../stores/connection-atoms';
import { terminalSessionsAtom, pendingAtom, full, splitAtom, type TerminalSession } from '../../stores/terminal-atoms';
import { confirmAction } from '../../lib/confirm';
import { cola } from '../../lib/api';
import { uploading } from '../sftp/upload-state';

export const recentAtom = atomWithStorage<string[]>('cola-recent', []);
export const maskAtom = atomWithStorage('cola-hide-addresses', false, undefined, { getOnInit: true });

export function connectionOf(session: TerminalSession) { return session.connectionId; }
export function navigate(target: string) { window.dispatchEvent(new CustomEvent('cola:navigate', { detail: target })); }
export function terminalEvent(id: string, action: string, value?: string) {
  const event = new CustomEvent('cola:terminal', { detail: { id, action, value }, cancelable: true });
  return !window.dispatchEvent(event);
}

export function useSessionActions() {
  const store = useStore();
  const sessions = () => store.get(terminalSessionsAtom);
  const get = (id: string) => sessions().find(s => s.id === id);
  function patch(id: string, values: Partial<TerminalSession>) {
    store.set(terminalSessionsAtom, all => all.map(s => s.id === id ? { ...s, ...values } : s));
  }
  function focus(id: string) {
    store.set(activeConnectionIdAtom, id);
    navigate('terminal');
    requestAnimationFrame(() => terminalEvent(id, 'focus'));
  }
  function title(name: string) {
    const used = new Set(sessions().map(s => s.name));
    let unique = name;
    for (let i = 2; used.has(unique); i++) unique = name + ' (' + i + ')';
    return unique;
  }
  function recent(connectionId: string) {
    store.set(recentAtom, prev => [connectionId, ...prev.filter(item => item !== connectionId)].slice(0, 30));
  }
  async function transport(id: string, target: SSHConnectionConfig, once?: LoginSecrets) {
    store.set(pendingAtom, list => [...list, { id, name: target.name }]);
    try {
      const result = await cola.connect({ connectionId: target.id, sessionId: id, once, revision: target.revision! });
      if (result.error || !result.sessionId) throw new Error(result.error || '无法建立会话');
      recent(target.id);
    } finally {
      store.set(pendingAtom, list => list.filter(p => p.id !== id));
    }
  }
  async function local() {
    const id = crypto.randomUUID();
    const { shell } = await window.cola.localOpen(id);
    const session: TerminalSession = {
      id, connectionId: 'local', local: true, name: title('本机 · ' + shell), host: shell,
      status: 'connected', generation: 1, connectedAt: Date.now(),
    };
    store.set(terminalSessionsAtom, prev => [...prev, session]);
    focus(id);
    return id;
  }
  async function reconnect(id: string, once?: LoginSecrets, background = false) {
    const previous = get(id);
    if (!previous || previous.status === 'connecting' || previous.status === 'connected') return false;
    patch(id, { status: 'connecting', error: undefined });
    try {
      const target = store.get(connectionsAtom).find(c => c.id === previous.connectionId);
      if (previous.local) await window.cola.localOpen(id);
      else {
        if (!target || !previous.target) throw new Error('连接已移除，请在连接中心重新添加');
        if (!sameTarget(target, previous.target)) throw new Error('连接目标已修改，请另开会话，避免混用远程文件');
        await transport(id, target, once);
      }
      if (!get(id)) { await cola.disconnect(id); return false; }
      patch(id, {
        status: 'connected', error: undefined, target,
        generation: previous.generation + 1, connectedAt: Date.now(),
      });
      if (!background) focus(id);
      return true;
    } catch (error) {
      patch(id, { status: 'error', error: userError(error) });
      return false;
    }
  }
  async function open(config: SSHConnectionConfig, forceNew = false, once?: LoginSecrets) {
    if (!forceNew) {
      const existing = sessions().filter(s => s.target && s.connectionId === config.id && sameTarget(s.target, config));
      const chosen = existing.find(s => s.status === 'connected') ?? existing[0];
      if (chosen) {
        focus(chosen.id);
        if (chosen.status !== 'connected') await reconnect(chosen.id, once);
        else recent(config.id);
        return chosen.id;
      }
    }
    const id = crypto.randomUUID();
    await transport(id, config, once);
    const session: TerminalSession = {
      id, connectionId: config.id, name: title(config.name), host: config.host, target: config,
      status: 'connected', generation: 1, connectedAt: Date.now(),
    };
    store.set(terminalSessionsAtom, prev => [...prev, session]);
    focus(id);
    return id;
  }
  async function duplicate(id: string) {
    const current = get(id);
    if (current?.local) return local();
    const target = store.get(connectionsAtom).find(c => c.id === current?.connectionId);
    if (!current?.target || !target || !sameTarget(target, current.target)) throw new Error('目标已修改或移除，请从连接中心新建会话');
    return open(target, true);
  }
  function join(id: string, next: string, axis: 'columns' | 'rows') {
    if (id === next || !get(id) || !get(next)) return;
    const split = store.get(splitAtom);
    let ids = split.ids.includes(id) ? split.ids : [id];
    if (!ids.includes(next)) ids = ids.length === 4 ? [id, next] : [...ids, next];
    store.set(splitAtom, { ...full, axis, ids });
    focus(next);
  }
  function ungroup(id: string) {
    store.set(splitAtom, split => {
      if (!split.ids.includes(id)) return split;
      const ids = split.ids.filter(i => i !== id);
      return ids.length < 2 ? full : { ...split, ids };
    });
  }
  async function close(id: string) {
    const s = get(id);
    if (!s) return;
    const warning = [
      s.dirty && '未保存的文件修改会丢失。',
      uploading.has(id) && '进行中的传输会中断。',
    ].filter(Boolean).join('');
    if ((warning || s.status === 'connected') && !await confirmAction({
      title: '关闭终端会话？', message: s.local ? '将结束「' + s.name + '」中的本地进程。'
        : '将断开「' + s.name + '」的 SSH 连接。', action: '关闭会话', warning,
    })) return;
    await cola.disconnect(id);
    const split = store.get(splitAtom);
    const previous = sessions();
    const remaining = previous.filter(x => x.id !== id);
    const nearest = remaining[Math.min(previous.findIndex(x => x.id === id), remaining.length - 1)];
    const sibling = split.ids.includes(id) ? remaining.find(x => split.ids.includes(x.id)) : null;
    ungroup(id);
    store.set(terminalSessionsAtom, remaining);
    if (store.get(activeConnectionIdAtom) === id) store.set(activeConnectionIdAtom, (sibling || nearest)?.id ?? null);
  }
  return { focus, open, local, reconnect, duplicate, join, ungroup, close, patch };
}

export function useOpenSession() { return useSessionActions().open; }
