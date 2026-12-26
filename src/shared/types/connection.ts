export interface ConnectionGroup {
  id: string;
  name: string;
  parentId?: string;
  color?: string;
  sort: number;
}

export interface ConnectionNote {
  id: string;
  connectionId: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface QuickCommand {
  id: string;
  name: string;
  command: string;
  description?: string;
  group?: string;
  executionCount: number;
  lastUsed?: number;
}

export interface AppState {
  activePage: 'connections' | 'terminal' | 'sftp' | 'settings' | 'ai';
  titleBarStyle: 'hidden' | 'default';
  theme: 'light' | 'dark' | 'system';
  fontSize: number;
  fontFamily: string;
}