import { DEFAULT_THEME_ID } from '../../shared/themes';

const STORAGE_KEY = 'cola-terminal-settings';

export interface TerminalSettings {
  themeId: string;
  fontSize: number;
  fontFamily: string;
  webglEnabled: boolean;
  highlight: boolean;
  cursorStyle: 'block' | 'bar' | 'underline';
  cursorBlink: boolean;
  scrollback: number;
}

const DEFAULT_SETTINGS: TerminalSettings = {
  themeId: DEFAULT_THEME_ID,
  fontSize: 13,
  fontFamily: 'JetBrains Mono, SF Mono, Menlo, Monaco, Consolas, monospace',
  webglEnabled: true,
  highlight: true,
  cursorStyle: 'block',
  cursorBlink: true,
  scrollback: 10000,
};

export function loadSettings(): TerminalSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_SETTINGS;
}

export function saveSettings(settings: TerminalSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}