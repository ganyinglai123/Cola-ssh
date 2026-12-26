import type { ConnectConfig } from 'ssh2';
import { SocksClient } from 'socks';
import type { SSHConnectionConfig } from '../../../shared/types/ssh';

export async function buildSSHOptions(config: SSHConnectionConfig): Promise<ConnectConfig> {
  const opts: ConnectConfig = {
    host: config.host, port: config.port, username: config.username,
    keepaliveInterval: 30000, keepaliveCountMax: 3, readyTimeout: 20000,
  };
  if (config.authMethod === 'password') opts.password = config.password ?? '';
  if (config.authMethod === 'key') {
    if (!config.privateKey) throw new Error('请先编辑连接并填写私钥');
    opts.privateKey = config.privateKey;
    opts.passphrase = config.passphrase || undefined;
  }
  if (config.authMethod === 'agent') {
    opts.agent = process.env.SSH_AUTH_SOCK || (process.platform === 'win32' ? 'pageant' : undefined);
    if (!opts.agent) throw new Error('未找到 SSH Agent，请检查 SSH_AUTH_SOCK');
  }

  const proxy = config.proxy;
  if (proxy) {
    if (proxy.type !== 'socks4' && proxy.type !== 'socks5') throw new Error('仅支持 SOCKS4 和 SOCKS5 代理');
    const { socket } = await SocksClient.createConnection({
      proxy: {
        host: proxy.host, port: proxy.port, type: proxy.type === 'socks4' ? 4 : 5,
        userId: proxy.username, password: proxy.password,
      },
      command: 'connect',
      destination: { host: config.host, port: config.port },
    });
    opts.sock = socket;
  }
  return opts;
}
