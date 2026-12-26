export interface SnippetInfo {
  id: string;
  name: string;
  category: string;
  updatedAt: number;
}

export interface Snippet extends SnippetInfo { command: string }

export interface TunnelDraft {
  sessionId: string;
  listenPort: number;
  destHost: string;
  destPort: number;
}
export interface Tunnel extends TunnelDraft {
  id: string; activeClients: number; error?: string;
}
