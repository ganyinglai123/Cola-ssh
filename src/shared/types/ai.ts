export const providers = {
  openai: { label: 'OpenAI 兼容', baseURL: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  responses: { label: 'OpenAI Responses', baseURL: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  anthropic: { label: 'Anthropic', baseURL: 'https://api.anthropic.com', model: 'claude-sonnet-4-5' },
};

export interface AIEndpoint {
  provider: keyof typeof providers;
  baseURL: string;
  stream?: boolean;
  model: string;
}

export interface AISettings extends AIEndpoint {
  source: 'saved' | 'environment' | 'none';
  configured: boolean;
  noKey: boolean;
}

export interface AIDraft extends AIEndpoint {
  apiKey: string;
  noKey: boolean;
}

export type AIMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export interface ChatRequest { id: string; messages: AIMessage[] }
export interface ChatDelta { id: string; text: string }
