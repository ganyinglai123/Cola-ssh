import { atom } from 'jotai';

export interface TerminalSession {
  id: string;
  connectionId?: string;
  name: string;
  host: string;
  status: 'connected' | 'disconnected' | 'error';
  error?: string;
  dirty?: boolean;
}

export const terminalSessionsAtom = atom<TerminalSession[]>([]);
