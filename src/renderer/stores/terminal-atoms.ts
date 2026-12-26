import { atom } from 'jotai';
import { atomWithStorage } from 'jotai/utils';
import type { SSHConnectionConfig } from '@shared/types/ssh';
import { activeConnectionIdAtom } from './connection-atoms';

export interface TerminalSession {
  id: string;
  connectionId: string;
  target?: SSHConnectionConfig;
  local?: boolean;
  name: string;
  host: string;
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
  generation: number;
  error?: string;
  dirty?: boolean;
  connectedAt?: number;
  lastDirectory?: string;
}
export interface Split { ids: string[]; axis: 'columns' | 'rows'; ratio: number; rowRatio: number }
export const full: Split = { ids: [], axis: 'columns', ratio: 0.5, rowRatio: 0.5 };
export const terminalSessionsAtom = atom<TerminalSession[]>([]);
export const currentSessionAtom = atom(get => get(terminalSessionsAtom).find(s => s.id === get(activeConnectionIdAtom)));
export const splitAtom = atom<Split>(full);
export const dockAtom = atom(false);
export const pendingAtom = atom<{ id: string; name: string }[]>([]);
export const autoReconnectAtom = atomWithStorage('cola-auto-reconnect', false);
export const focusedSearchAtom = atom<string | null>(null);
export const toolAtom = atom<'snippets' | 'tunnels' | 'layout' | 'shortcuts' | 'split' | null>(null);

export interface SessionLayout {
  id: string; name: string;
  items: { connectionId: string; revision?: number; local: boolean; title: string }[];
  selected: number;
  split: Omit<Split, 'ids'> & { positions: number[] };
}
export const savedLayoutsAtom = atomWithStorage<SessionLayout[]>('cola-layouts-v1', []);
