import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import type { AIDraft } from '../../../shared/types/ai';
import { resolveAISettings } from './ai-settings';

export type AIMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export class AIService {
  static async chat(messages: AIMessage[], draft?: AIDraft): Promise<{ content: string }> {
    const { provider, baseURL, model, apiKey } = resolveAISettings(draft);
    const options = { apiKey, baseURL, timeout: draft ? 20000 : 90000, maxRetries: 0 };
    try {
      if (provider === 'openai') {
        const client = new OpenAI({ ...options, organization: null, project: null });
        const response = await client.chat.completions.create({ model, messages }, {
          headers: apiKey ? {} : { Authorization: null },
        });
        return { content: response.choices[0]?.message?.content || '' };
      }
      const client = new Anthropic({ ...options, authToken: null });
      const response = await client.messages.create({
        model, max_tokens: draft ? 32 : 1024,
        system: messages.find(m => m.role === 'system')?.content || '',
        messages: messages.filter(m => m.role !== 'system')
          .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
      });
      return { content: response.content.map(block => block.type === 'text' ? block.text : '').join('') };
    } catch (err) {
      // SDK errors can include request details. Return only a controlled message over IPC.
      const status = (err as { status?: number }).status;
      if (status === 401 || status === 403) throw new Error('认证失败，请检查 API Key 和模型权限');
      if (status === 429) throw new Error('服务限流或额度不足，请检查账户后重试');
      if (status === 404 || status === 400) throw new Error('请检查接口地址、服务类型和模型名称');
      throw new Error(status ? `服务返回 HTTP ${status}，请检查接口配置` : '连接超时或服务不可达，请检查网络和接口地址');
    }
  }

  static async test(draft: AIDraft) {
    const reply = await this.chat([{ role: 'user', content: 'Reply only with OK.' }], draft);
    if (!reply.content.trim()) throw new Error('模型未返回文本，请检查模型配置');
    return true;
  }

  static async explain(command: string) {
    return this.chat([
      { role: 'system', content: '你是一个 SSH/运维助手，用中文简洁解释命令。' },
      { role: 'user', content: `解释这个命令：${command}` },
    ]);
  }
}
