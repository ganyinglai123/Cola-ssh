import ssh2, { type ConnectConfig } from 'ssh2';
import type { SessionSecurity } from './security';
import { SocksClient } from 'socks';
import type { SSHConnectionConfig } from '../../../shared/types/ssh';

export async function buildSSHOptions(config: SSHConnectionConfig, security: SessionSecurity): Promise<ConnectConfig> {
  const opts: ConnectConfig = {
    host: config.host, port: config.port, username: config.username,
    keepaliveInterval: 15000, keepaliveCountMax: 3, readyTimeout: 120000, tryKeyboard: true,
  };
  if (config.authMethod === 'password') {
    opts.password = config.password || (await security.prompt('密码仅用于本次登录，不会保存。', [{ label: '登录密码', type: 'password' }]))[0];
  }
  if (config.authMethod === 'key') {
    let { privateKey, passphrase } = config;
    if (!privateKey) {
      [privateKey, passphrase] = await security.prompt('密钥仅用于本次登录，不会保存。', [
        { label: '私钥内容', type: 'key' }, { label: '私钥口令（选填）', type: 'password', optional: true },
      ]);
    }
    const parsed = ssh2.utils.parseKey(privateKey, passphrase || undefined);
    if (parsed instanceof Error && !passphrase && /encrypted|passphrase/i.test(parsed.message)) {
      [passphrase] = await security.prompt('该私钥已加密，口令仅用于本次登录。', [{ label: '私钥口令', type: 'password' }]);
    }
    opts.privateKey = privateKey;
    opts.passphrase = passphrase || undefined;
  }
  if (config.authMethod === 'agent') {
    opts.agent = process.env.SSH_AUTH_SOCK || (process.platform === 'win32' ? 'pageant' : undefined);
    if (!opts.agent) throw new Error('未找到 SSH Agent，请检查 SSH_AUTH_SOCK');
  }

  const proxy = config.proxy;
  if (proxy) {
    if (proxy.type !== 'socks4' && proxy.type !== 'socks5') throw new Error('仅支持 SOCKS4 和 SOCKS5 代理');
    let password = proxy.password;
    if (proxy.type === 'socks5' && proxy.username && !password)
      [password] = await security.prompt('连接 ' + proxy.host + ' 上的 SOCKS5 代理。', [{ label: '代理密码', type: 'password', optional: true }]);
    const { socket } = await SocksClient.createConnection({
      timeout: 16000,
      proxy: {
        host: proxy.host, port: proxy.port, type: proxy.type === 'socks4' ? 4 : 5,
        userId: proxy.username, password,
      },
      command: 'connect',
      destination: { host: config.host, port: config.port },
    });
    opts.sock = socket;
  }
  return opts;
}
