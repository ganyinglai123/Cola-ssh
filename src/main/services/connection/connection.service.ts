import { randomUUID } from 'node:crypto';
import { eq, desc } from 'drizzle-orm';
import * as schema from '../../db/schema';
import { getDb } from '../../db/db';
import type { SSHConnectionConfig, ProxyConfig } from '../../../shared/types/ssh';

type ConnectionRow = typeof schema.connections.$inferSelect;

function rowToConfig(row: ConnectionRow): SSHConnectionConfig {
  const config: SSHConnectionConfig = {
    id: row.id,
    name: row.name,
    host: row.host,
    port: row.port,
    username: row.username,
    authMethod: row.authMethod as SSHConnectionConfig['authMethod'],
    color: row.color || undefined,
    group: row.groupId || undefined,
  };

  if (row.password) config.password = row.password;
  if (row.privateKey) config.privateKey = row.privateKey;
  if (row.passphrase) config.passphrase = row.passphrase;
  if (row.proxyHost && row.proxyPort) {
    config.proxy = {
      host: row.proxyHost,
      port: row.proxyPort,
      type: (row.proxyType as ProxyConfig['type']) || 'socks5',
    };
  }

  return config;
}

function configToRow(config: SSHConnectionConfig, now = Date.now()): typeof schema.connections.$inferInsert {
  return {
    id: config.id,
    name: config.name,
    host: config.host,
    port: config.port,
    username: config.username,
    authMethod: config.authMethod,
    password: config.password ?? null,
    privateKey: config.privateKey ?? null,
    passphrase: config.passphrase ?? null,
    proxyHost: config.proxy?.host ?? null,
    proxyPort: config.proxy?.port ?? null,
    proxyType: config.proxy?.type ?? null,
    color: config.color ?? null,
    groupId: config.group ?? null,
    sort: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function validate(config: SSHConnectionConfig): void {
  if (!config || ![config.name, config.host, config.username].every(v => typeof v === 'string' && v.trim())) {
    throw new Error('请填写连接名称、主机地址和用户名');
  }
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('端口应为 1 到 65535 的整数');
  if (!['password', 'key', 'agent'].includes(config.authMethod)) throw new Error('认证方式无效');
  if (config.proxy && (!config.proxy.host || !Number.isInteger(config.proxy.port) ||
      !['socks4', 'socks5'].includes(config.proxy.type))) throw new Error('代理配置无效或暂不支持');
}

export class ConnectionService {
  static list(): SSHConnectionConfig[] {
    const db = getDb();
    const rows = db.select().from(schema.connections).orderBy(desc(schema.connections.updatedAt)).all();
    return rows.map(rowToConfig);
  }

  static create(config: SSHConnectionConfig): SSHConnectionConfig {
    const db = getDb();
    validate(config);
    const normalized = { ...config, id: config.id || randomUUID() };
    db.insert(schema.connections).values(configToRow(normalized)).run();
    return normalized;
  }

  static update(config: SSHConnectionConfig): SSHConnectionConfig {
    const db = getDb();
    validate(config);
    const { createdAt, sort, ...values } = configToRow(config);
    db.update(schema.connections).set(values).where(eq(schema.connections.id, config.id)).run();
    return config;
  }

  static delete(id: string): { success: true } {
    const db = getDb();
    db.delete(schema.connections).where(eq(schema.connections.id, id)).run();
    return { success: true };
  }

  static importMany(configs: SSHConnectionConfig[]): SSHConnectionConfig[] {
    if (!Array.isArray(configs) || !configs.length) throw new Error('未找到连接配置');
    return getDb().transaction(tx => configs.map(config => {
      validate(config);
      const entry = { ...config, id: randomUUID() };
      tx.insert(schema.connections).values(configToRow(entry)).run();
      return entry;
    }));
  }

  static exportAll(): { version: number; exportedAt: number; connections: SSHConnectionConfig[] } {
    return {
      version: 1,
      exportedAt: Date.now(),
      connections: this.list().map(({ password, privateKey, passphrase, ...entry }) => entry),
    };
  }
}