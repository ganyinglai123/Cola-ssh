import { atomWithStorage } from 'jotai/utils';
import { useAtomValue, useSetAtom } from 'jotai';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import { activeConnectionIdAtom } from '../../stores/connection-atoms';
import { terminalSessionsAtom, type TerminalSession } from '../../stores/terminal-atoms';
import { cola } from '../../lib/api';

export const recentAtom = atomWithStorage<string[]>('cola-recent', []);
export const maskAtom = atomWithStorage('cola-hide-addresses', false);

export function connectionOf(session: TerminalSession) {
  return session.connectionId ?? session.id;
}

export function useOpenSession() {
  const sessions = useAtomValue(terminalSessionsAtom);
  const setSessions = useSetAtom(terminalSessionsAtom);
  const setActive = useSetAtom(activeConnectionIdAtom);
  const setRecent = useSetAtom(recentAtom);

  return async (config: SSHConnectionConfig, forceNew = false) => {
    const { id: connectionId, name, host } = config;
    const existing = sessions.find(s => connectionOf(s) === connectionId && s.status === 'connected');
    let id = existing?.id;
    if (!id || forceNew) {
      // Each channel gets a fresh transport ID. The saved connection stays independent.
      const result = await cola.connect({ ...config, id: crypto.randomUUID() });
      if (result.error || !result.sessionId) throw new Error(result.error || '无法建立会话');
      const sessionId: string = result.sessionId;
      id = sessionId;
      setSessions(prev => {
        const names = new Set(prev.map(s => s.name));
        let title = name;
        for (let i = 2; names.has(title); i++) title = name + ' (' + i + ')';
        return [...prev, { id: sessionId, connectionId, name: title, host, status: 'connected' }];
      });
    }
    setRecent(prev => [connectionId, ...prev.filter(item => item !== connectionId)].slice(0, 20));
    setActive(id);
    window.dispatchEvent(new CustomEvent('cola:navigate', { detail: 'terminal' }));
  };
}
