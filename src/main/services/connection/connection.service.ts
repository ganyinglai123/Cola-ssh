import { randomUUID } from 'node:crypto';
import type { SQLInputValue } from 'node:sqlite';
import { getDb, transaction } from '../../db/db';
import type { ConnectionRow } from '../../db/schema';
import { normalizeHost, sameTarget, validHost, validPort } from '../../../shared/connection';
import type { SSHConnectionConfig } from '../../../shared/types/ssh';
import type { LoginSecrets, SessionRequest, VaultStatus } from '../../../shared/types/security';
import { canProtect, seal, unseal } from '../secrets';

type Config = SSHConnectionConfig;
const credentialFields = ['password', 'privateKey', 'passphrase', 'proxyPassword'] as const;
const changed = '此连接已被修改或移除，请刷新连接列表后重试';

function stringField(value: unknown, label: string, max = 240, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.length > max || /[\p{Cc}\p{Cf}]/u.test(value) ||
    (required && !value.trim())) throw new Error('请检查' + label);
  return value.trim();
}

function clean(input: Config, id: string): Config {
  if (!input || typeof input !== 'object') throw new Error('连接配置格式无效');
  const host = normalizeHost(stringField(input.host, '主机地址', 255, true));
  if (!validHost(host)) throw new Error('主机地址应为 IP 或域名，不含协议、用户和端口');
  if (!validPort(input.port)) throw new Error('端口应为 1 到 65535 的整数');
  if (!['password', 'key', 'agent'].includes(input.authMethod)) throw new Error('认证方式无效');
  const config: Config = {
    id, host, port: input.port,
    name: stringField(input.name, '连接名称', 160, true),
    username: stringField(input.username, '用户名', 128, true),
    authMethod: input.authMethod, group: stringField(input.group, '分组', 120) || undefined,
    color: typeof input.color === 'string' && /^#[\da-f]{6}$/i.test(input.color) ? input.color : undefined,
  };
  if (input.proxy) {
    const { type, port } = input.proxy;
    const address = normalizeHost(stringField(input.proxy.host, '代理地址', 255, true));
    if (!['socks4', 'socks5'].includes(type) || !validHost(address) || !validPort(port)) throw new Error('代理配置无效');
    config.proxy = { type, host: address, port, username: stringField(input.proxy.username, '代理用户') || undefined };
  }
  return config;
}

function getRow(id: string) {
  const row = getDb().prepare('SELECT * FROM connections WHERE id = ?').get(id);
  if (!row) throw new Error(changed);
  return row as unknown as ConnectionRow;
}

function allRows() {
  return getDb().prepare('SELECT * FROM connections ORDER BY updated_at DESC, rowid DESC').all() as unknown as ConnectionRow[];
}

function legacy(row: ConnectionRow) {
  return !!(row.password || row.private_key || row.passphrase);
}

// Build the public object field-by-field. Never spread untrusted inputs or secrets back to a renderer.
function summary(row: ConnectionRow): Config {
  const flags = row.credential_flags;
  return {
    id: row.id, name: row.name, host: row.host, username: row.username, port: row.port,
    authMethod: row.auth_method, group: row.group_id || undefined, color: row.color || undefined,
    proxy: row.proxy_host && row.proxy_port ? {
      type: row.proxy_type || 'socks5', port: row.proxy_port, host: row.proxy_host,
      username: row.proxy_user || undefined,
    } : undefined,
    revision: row.updated_at,
    saved: {
      password: !!(flags & 1) || !!row.password,
      privateKey: !!(flags & 2) || !!row.private_key,
      passphrase: !!(flags & 4) || !!row.passphrase,
      proxyPassword: !!(flags & 8),
      legacy: legacy(row),
    },
  };
}

// Bind the encrypted material to the destination. A copied blob or an edited address
// must not make a password usable for another server, account or proxy.
function binding(c: Config) {
  return JSON.stringify([c.id, normalizeHost(c.host), c.port, c.username, c.authMethod,
    c.proxy?.type, c.proxy?.host, c.proxy?.port, c.proxy?.username]);
}

function checkSecrets(input: LoginSecrets): LoginSecrets {
  const result: LoginSecrets = {};
  for (const name of credentialFields) {
    const value = input[name];
    if (value == null || value === '') continue;
    if (typeof value !== 'string' || value.includes('\0') || value.length > (name === 'privateKey' ? 131072 : 4096)) {
      throw new Error('认证内容无效或过长');
    }
    result[name] = value;
  }
  return result;
}

async function protectedFields(config: Config, secrets: LoginSecrets) {
  const flags = credentialFields.reduce((mask, key, i) => secrets[key] ? mask | (1 << i) : mask, 0);
  const credentials = flags ? await seal(JSON.stringify({ target: binding(config), secrets })) : null;
  return { credentials, flags };
}

async function unlock(row: ConnectionRow) {
  if (legacy(row)) throw new Error('旧版凭据尚未保护。请在「设置 → 安全」中迁移，或编辑连接并重新填写。');
  if (!row.credentials) return {};
  const value = JSON.parse(await unseal(row.credentials));
  if (value.target !== binding(summary(row))) throw new Error('凭据与主机信息不匹配，请重新填写认证信息');
  return checkSecrets(value.secrets);
}

async function prepare(input: Config, original?: ConnectionRow) {
  const id = original?.id || randomUUID();
  const config = clean(input, id);
  const old = original && summary(original);
  const keep = old && input.remember !== false && sameTarget(config, old);
  const incoming = checkSecrets({
    password: config.authMethod === 'password' ? input.password : undefined,
    privateKey: config.authMethod === 'key' ? input.privateKey : undefined,
    passphrase: config.authMethod === 'key' ? input.passphrase : undefined,
    proxyPassword: config.proxy?.type === 'socks5' ? input.proxy?.password : undefined,
  });
  let vault: { credentials: string | null; flags: number };
  if (input.remember === false) {
    vault = { credentials: null, flags: 0 };
  } else if (original && keep && !legacy(original) && !Object.keys(incoming).length) {
    vault = { credentials: original.credentials, flags: original.credential_flags };
  } else {
    let prev: LoginSecrets = {};
    if (original && keep) {
      const needsExisting = (old?.saved?.password && !incoming.password)
        || (old?.saved?.privateKey && !incoming.privateKey)
        || (old?.saved?.proxyPassword && !incoming.proxyPassword);
      if (needsExisting) prev = await unlock(original);
    }
    // A replacement key never inherits an unrelated passphrase.
    if (incoming.privateKey) delete prev.passphrase;
    vault = await protectedFields(config, { ...prev, ...incoming });
  }
  const values: Record<string, SQLInputValue> = {
    id, name: config.name, host: config.host, port: config.port, username: config.username,
    auth: config.authMethod, group_id: config.group ?? null, color: config.color ?? null,
    proxy_host: config.proxy?.host ?? null, proxy_type: config.proxy?.type ?? null,
    proxy_port: config.proxy?.port ?? null, proxy_user: config.proxy?.username ?? null,
    credentials: vault.credentials, flags: vault.flags,
    updated: Math.max(Date.now(), (original?.updated_at ?? 0) + 1),
  };
  return values;
}

function insert(values: Record<string, SQLInputValue>) {
  getDb().prepare(
    'INSERT INTO connections (id,name,host,port,username,auth_method,group_id,color,proxy_host,proxy_type,' +
    'proxy_port,proxy_user,credentials,credential_flags,created_at,updated_at) VALUES ' +
    '($id,$name,$host,$port,$username,$auth,$group_id,$color,$proxy_host,$proxy_type,' +
    '$proxy_port,$proxy_user,$credentials,$flags,$updated,$updated)'
  ).run(values);
  return summary(getRow(values.id as string));
}

export class ConnectionService {
  static list() { return allRows().map(summary); }

  static async create(input: Config) {
    return insert(await prepare(input));
  }

  static async update(input: Config) {
    const old = getRow(input.id);
    if (input.revision !== old.updated_at) throw new Error(changed);
    const values = await prepare(input, old);
    const result = getDb().prepare(
      'UPDATE connections SET name=$name,host=$host,port=$port,username=$username,auth_method=$auth,' +
      'group_id=$group_id,color=$color,proxy_host=$proxy_host,proxy_type=$proxy_type,proxy_port=$proxy_port,' +
      'proxy_user=$proxy_user,credentials=$credentials,credential_flags=$flags,updated_at=$updated,' +
      'password=NULL,private_key=NULL,passphrase=NULL WHERE id=$id AND updated_at=$revision'
    ).run({ ...values, revision: input.revision });
    if (!result.changes) throw new Error(changed);
    if (legacy(old)) getDb().exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return summary(getRow(input.id));
  }

  static delete(id: string) {
    const row = getRow(id);
    getDb().prepare('DELETE FROM connections WHERE id=?').run(id);
    if (legacy(row)) getDb().exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return { success: true };
  }

  static async importMany(inputs: Config[]) {
    if (!Array.isArray(inputs) || !inputs.length) throw new Error('未找到连接配置');
    if (inputs.length > 2000) throw new Error('每次最多导入 2000 条连接');
    const ready: Awaited<ReturnType<typeof prepare>>[] = [];
    for (const [index, entry] of inputs.entries()) {
      try { ready.push(await prepare(entry)); }
      catch (err) { throw new Error('第 ' + (index + 1) + ' 条连接，' + (err as Error).message); }
    }
    return transaction(getDb(), () => ready.map(insert));
  }

  static exportAll() {
    return {
      version: 1,
      exportedAt: Date.now(),
      connections: this.list().map(({ saved, revision, ...entry }) => entry),
    };
  }

  static async resolve(request: SessionRequest) {
    const row = getRow(request.connectionId);
    if (request.revision !== row.updated_at) throw new Error(changed);
    const config = clean(summary(row), row.id);
    const login = { ...await unlock(row), ...checkSecrets(request.once ?? {}) };
    if (getRow(row.id).updated_at !== row.updated_at) throw new Error(changed);
    if (config.authMethod === 'password') config.password = login.password;
    if (config.authMethod === 'key') {
      config.privateKey = login.privateKey;
      config.passphrase = login.passphrase;
    }
    if (config.proxy) config.proxy.password = login.proxyPassword;
    return config;
  }

  static async status(): Promise<VaultStatus> {
    const rows = allRows();
    return {
      available: await canProtect(),
      protectedCount: rows.filter(r => !!r.credentials).length,
      legacyCount: rows.filter(legacy).length,
    };
  }

  static async migrate() {
    const rows = allRows().filter(legacy);
    // Read-back verified encryption precedes the single atomic database write.
    const ready: ({ row: ConnectionRow } & Awaited<ReturnType<typeof protectedFields>>)[] = [];
    for (const row of rows) {
      if (row.credentials) throw new Error('发现新旧凭据并存，请手动编辑该连接后再迁移');
      const secrets = checkSecrets({
        password: row.password ?? undefined, privateKey: row.private_key ?? undefined,
        passphrase: row.passphrase ?? undefined,
      });
      ready.push({ row, ...await protectedFields(summary(row), secrets) });
    }
    const db = getDb();
    transaction(db, () => {
      const update = db.prepare(
        'UPDATE connections SET credentials=?,credential_flags=?,password=NULL,private_key=NULL,passphrase=NULL,' +
        'updated_at=? WHERE id=? AND updated_at=?'
      );
      for (const { row, credentials, flags } of ready) {
        if (!credentials || !sameTarget(summary(row), summary(getRow(row.id)))) throw new Error(changed);
        if (!update.run(credentials, flags, Math.max(Date.now(), row.updated_at + 1), row.id, row.updated_at).changes) {
          throw new Error(changed);
        }
      }
    });
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return this.list();
  }
}
