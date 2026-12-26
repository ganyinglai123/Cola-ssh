export interface SSHConnectionConfig {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  authMethod: 'password' | 'key' | 'agent';
  password?: string;
  privateKey?: string;
  passphrase?: string;
  proxy?: ProxyConfig;
  color?: string;
  group?: string;
}

export interface ProxyConfig {
  host: string;
  port: number;
  type: 'socks4' | 'socks5' | 'http';
  username?: string;
  password?: string;
}

export interface SSHSessionStatus {
  sessionId: string;
  connectionId: string;
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
  error?: string;
  connectedAt?: number;
  disconnectedAt?: number;
}

export interface PortForwardConfig {
  id: string;
  connectionId: string;
  type: 'local' | 'remote' | 'dynamic';
  listenHost: string;
  listenPort: number;
  destHost?: string;
  destPort?: number;
}

export interface SFTPFileInfo {
  name: string;
  path: string;
  isDir: boolean;
  isFile: boolean;
  isSymlink: boolean;
  size: number;
  modifyTime: number;
  accessTime: number;
  mode: number;
  uid: number;
  gid: number;
}