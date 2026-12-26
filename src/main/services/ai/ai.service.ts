import { randomUUID } from 'node:crypto';
import type { AIDraft, AIMessage, ChatRequest } from '../../../shared/types/ai';
import { resolveAISettings } from './ai-settings';

class ChatError extends Error {}
function responseText(data: any): string {
  const text = data?.choices?.[0]?.message?.content ?? data?.output_text;
  if (typeof text === 'string') return text;
  const content = data?.content ?? data?.output?.flatMap?.((item: any) => item.content || []);
  if (!Array.isArray(content)) return '';
  return content.filter(c => c && (c.type === 'text' || c.type === 'output_text') && typeof c.text === 'string')
    .map(c => c.text).join('');
}

function httpError(status: number) {
  if (status === 401 || status === 403) return '认证失败，请检查 API Key 和模型权限';
  if (status === 429) return '请求过于频繁或额度不足，请稍后重试';
  if (status === 404 || status === 400) return '请检查接口地址、类型和模型名称。如果服务不支持流式输出，请在配置中关闭。';
  if (status >= 300 && status < 400) return '接口发生重定向，已停止发送。请直接填写最终接口地址。';
  return '服务返回 HTTP ' + status + '，请检查接口配置';
}

function request(config: AIDraft, messages: AIMessage[], test: boolean) {
  const { provider, model, baseURL, apiKey } = config;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const stream = !test && config.stream !== false;
  const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
  const turns = messages.filter(m => m.role !== 'system');
  if (provider === 'anthropic') {
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
    return { url: baseURL + '/v1/messages', headers,
      body: { model, system: system || undefined, messages: turns, max_tokens: test ? 32 : 4096, stream } };
  }
  if (apiKey) headers.authorization = 'Bearer ' + apiKey;
  if (provider === 'responses') return {
    url: baseURL + '/responses', headers, body: { model, instructions: system || undefined, input: turns, stream, store: false },
  };
  return { url: baseURL + '/chat/completions', headers, body: { model, messages, stream } };
}

// Handle both streamed SSE frames (including split UTF-8 sequences) and services
// that return one JSON object even when streaming is requested.
async function readReply(response: Response, emit: (text: string) => void) {
  if (!response.ok) throw new ChatError(httpError(response.status));
  if (!response.body) throw new ChatError('模型未返回文本内容');
  const isEvents = response.headers.get('content-type')?.includes('text/event-stream');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', output = '', frame = '', done = false, bytes = 0;
  function dispatch() {
    const row = frame.trim();
    frame = '';
    if (!row) return;
    if (row === '[DONE]') { done = true; return; }
    const obj = JSON.parse(row);
    if (obj.error || obj.type === 'response.failed' || obj.type === 'error') throw new ChatError('生成失败，请检查模型、用量和接口设置');
    const piece = obj.type === 'content_block_delta' ? obj.delta?.text :
      obj.type === 'response.output_text.delta' ? obj.delta : obj.choices?.[0]?.delta?.content;
    if (typeof piece === 'string' && piece.length) {
      output += piece;
      emit(piece);
    }
    if (obj.type === 'response.completed' || obj.type === 'message_stop') done = true;
  }
  try {
    while (!done) {
      const result = await reader.read();
      bytes += result.value?.byteLength ?? 0;
      if (bytes > 8 * 1024 * 1024) throw new ChatError('模型返回内容过长，请缩小问题范围后重试');
      buffer += decoder.decode(result.value, { stream: !result.done });
      if (isEvents) {
        if (result.done) buffer += '\n\n';
        let split;
        while (!done && (split = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, split).replace(/\r$/, '');
          buffer = buffer.slice(split + 1);
          if (!line) dispatch();
          else if (line.startsWith('data:')) frame += line.slice(5).trimStart() + '\n';
        }
      }
      if (result.done) break;
    }
    if (!isEvents) output = responseText(JSON.parse(buffer));
    if (!output.trim()) throw new ChatError('模型未返回文本，请检查模型配置');
    return output;
  } finally { await reader.cancel().catch(() => {}); }
}

function cleanMessages(input: AIMessage[]) {
  if (!Array.isArray(input) || !input.length || input.length > 100) throw new ChatError('对话过长，请新建对话');
  let length = 0;
  return input.map(({ role, content }) => {
    if (!['user','system','assistant'].includes(role) || typeof content !== 'string' || (length += content.length) > 150000)
      throw new ChatError('消息内容无效或过长，请精简后重试');
    return { role, content };
  });
}

export class AIService {
  private static active = new Map<string, AbortController>();

  static cancel(id: string) { this.active.get(id)?.abort(); }
  static stopAll() { for (const controller of this.active.values()) controller.abort(); }

  static async chat({ id, messages }: ChatRequest, emit: (text: string) => void, draft?: AIDraft) {
    if (this.active.has(id) || this.active.size >= 6 || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('请稍后再试');
    const controller = new AbortController();
    this.active.set(id, controller);
    const timer = setTimeout(() => controller.abort('timeout'), draft ? 20000 : 120000);
    try {
      const config = await resolveAISettings(draft);
      const { url, headers, body } = request(config, cleanMessages(messages), !!draft);
      try {
        const response = await fetch(url, {
          method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal, redirect: 'manual',
        });
        return { content: await readReply(response, emit) };
      } catch (error) {
        if (controller.signal.aborted) throw new Error(controller.signal.reason === 'timeout' ? '服务响应超时，请重试' : '已停止生成');
        if (error instanceof ChatError) throw error;
        if (error instanceof SyntaxError) throw new Error('接口返回格式无效，请核对基础地址和服务类型');
        throw new Error('服务不可达，请检查网络和接口地址');
      }
    } finally {
      controller.abort();
      this.active.delete(id);
      clearTimeout(timer);
    }
  }

  static async test(draft: AIDraft) {
    await this.chat({ id: randomUUID(), messages: [{ role: 'user', content: 'Reply only with OK.' }] }, () => {}, draft);
    return true;
  }
}
