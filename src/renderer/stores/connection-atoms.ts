import { atom } from 'jotai';
import type { SSHConnectionConfig } from '@shared/types/ssh';

export const activeConnectionIdAtom = atom<string | null>(null);
export const connectionsAtom = atom<SSHConnectionConfig[]>([]);
