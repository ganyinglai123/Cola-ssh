import { app } from 'electron';
import { seal, unseal } from '../secrets';
import fs from 'node:fs';
import path from 'node:path';
import { providers, type AIDraft, type AISettings, type AIEndpoint } from '../../../shared/types/ai';

const file = () => path.join(app.getPath('userData'), 'ai-settings.json');
type Stored = AIEndpoint & { encrypted?: string; noKey: boolean };

function endpoint(input: AIEndpoint): AIEndpoint {
  const { provider } = input;
  if (provider !== 'openai' && provider !== 'anthropic' && provider !== 'responses') throw new Error('请先选择服务类型');
  const model = input.model.trim();
  if (!model || model.length > 256 || /[\r\n]/.test(model)) throw new Error('请填写模型名称');
  let url: URL;
  try { url = new URL(input.baseURL.trim()); } catch { throw new Error('请输入完整的接口地址'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('请填写 HTTP 或 HTTPS 基础地址，不要附带密钥或查询参数');
  }
  const suffix = provider === 'openai' ? /\/chat\/completions$/ : provider === 'responses' ? /\/responses$/ : /\/v1(?:\/messages)?$/;
  const baseURL = url.href.replace(/\/+$/, '').replace(suffix, '');
  return { provider, model, baseURL, stream: input.stream !== false };
}

function environment() {
  const provider = !process.env.OPENAI_API_KEY && process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'openai';
  const prefix = provider === 'openai' ? 'OPENAI' : 'ANTHROPIC';
  const defaults = providers[provider];
  const config = endpoint({
    provider, model: process.env[prefix + '_MODEL'] || defaults.model,
    baseURL: process.env[prefix + '_BASE_URL'] || defaults.baseURL,
  });
  return { ...config, apiKey: process.env[prefix + '_API_KEY'] || '', noKey: false };
}

function read(): Stored | undefined {
  if (!fs.existsSync(file())) return;
  try {
    const raw = JSON.parse(fs.readFileSync(file(), 'utf8'));
    return { ...endpoint(raw), noKey: raw.noKey === true, encrypted: raw.encrypted };
  } catch { throw new Error('AI 配置无法读取，请重置后重新填写'); }
}

function matches(a: AIEndpoint, b: AIEndpoint) {
  return a.provider === b.provider && a.baseURL === b.baseURL;
}

export function getAISettings(): AISettings {
  const stored = read();
  const config = stored ?? environment();
  const source = stored?.encrypted ? 'saved' :
    !config.noKey && matches(config, environment()) && environment().apiKey ? 'environment' : 'none';
  return { ...endpoint(config), noKey: config.noKey, source, configured: source !== 'none' || config.noKey };
}

export async function resolveAISettings(draft?: AIDraft): Promise<AIDraft> {
  const stored = read();
  const config = endpoint(draft ?? stored ?? environment());
  const noKey = draft?.noKey ?? stored?.noKey ?? false;
  if (noKey) {
    if (config.provider === 'anthropic' || new URL(config.baseURL).hostname === 'api.openai.com') throw new Error('免密模式仅适用于自定义 OpenAI 兼容服务');
    return { ...config, noKey, apiKey: '' };
  }
  let apiKey = draft?.apiKey.trim() || '';
  if (!apiKey && stored?.encrypted && matches(config, stored)) {
    try {
      const secret = JSON.parse(await unseal(stored.encrypted));
      if (matches(config, secret)) apiKey = secret.apiKey;
    } catch { throw new Error('无法解密本机密钥，请重新填写 API Key'); }
  }
  if (!apiKey && matches(config, environment())) apiKey = environment().apiKey;
  if (!apiKey) throw new Error('请为当前接口填写 API Key');
  if (apiKey.length > 8192 || /[\r\n]/.test(apiKey)) throw new Error('请检查 API Key 格式');
  const url = new URL(config.baseURL);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('携带密钥的远程接口请使用 HTTPS');
  }
  return { ...config, apiKey, noKey };
}

export async function saveAISettings(draft: AIDraft) {
  const current = read();
  const { apiKey, ...settings } = await resolveAISettings(draft);
  const stored: Stored = { ...settings };
  if (!settings.noKey && draft.apiKey.trim()) {
    stored.encrypted = await seal(JSON.stringify({ ...settings, apiKey }));
  } else if (!settings.noKey && current && matches(current, settings)) {
    stored.encrypted = current.encrypted;
  }
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(stored), { mode: 0o600 });
  fs.renameSync(tmp, file());
  return getAISettings();
}

export function resetAISettings() {
  if (fs.existsSync(file())) fs.unlinkSync(file());
  return getAISettings();
}
