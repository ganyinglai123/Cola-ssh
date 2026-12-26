import { atom } from 'jotai';
import { loadSettings, type TerminalSettings } from '../lib/settings';

export const terminalSettingsAtom = atom<TerminalSettings>(loadSettings());