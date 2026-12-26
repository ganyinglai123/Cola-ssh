import { createHash, randomUUID } from 'node:crypto';
import type { WebContents } from 'electron';
import type { LoginField, SecurityQuestion, SecurityAnswer, TrustedHost } from '../../../shared/types/security';
import type { SSHConnectionConfig } from '../../../shared/types/ssh';
import { getDb } from '../../db/db';

type Response = { owner: WebContents; respond: (answer: SecurityAnswer) => void };
const pending = new Map<string, Response>();
export function answerQuestion(sender: WebContents, answer: SecurityAnswer) {
  const task = pending.get(answer?.id);
  if (!task || task.owner !== sender) return false;
  task.respond(answer);
  return true;
}

type Details = { kind: 'identity'; algorithm: string; fingerprint: string; previous?: string }
  | { kind: 'login'; message: string; fields: LoginField[] };

function ask(owner: WebContents, signal: AbortSignal, config: SSHConnectionConfig, details: Details) {
  const { host, port, name, username } = config;
  const id = randomUUID();
  const question: SecurityQuestion = { id, host, port, name, username, ...details };
  return new Promise<SecurityAnswer>((resolve, reject) => {
    if (owner.isDestroyed() || signal.aborted) return reject(new Error('连接已取消'));
    const abort = () => done(undefined, '连接已取消');
    const timeout = setTimeout(() => done(undefined, '确认已超时，请重新连接'), 105000);
    function done(answer?: SecurityAnswer, failure?: string) {
      if (!pending.delete(id)) return;
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      if (!owner.isDestroyed()) owner.send('security:dismiss', id);
      if (answer) resolve(answer);
      else reject(new Error(failure));
    }
    pending.set(id, { owner, respond: done });
    signal.addEventListener('abort', abort, { once: true });
    try { owner.send('security:question', question); }
    catch { abort(); }
  });
}

export function trustedHosts() {
  return getDb().prepare(
    'SELECT host,port,algorithm,fingerprint,trusted_at AS trustedAt,last_seen AS lastSeen ' +
    'FROM trusted_hosts ORDER BY last_seen DESC'
  ).all() as unknown as TrustedHost[];
}

export function forgetHost({ host, port, fingerprint }: TrustedHost) {
  return !!getDb().prepare('DELETE FROM trusted_hosts WHERE host=? AND port=? AND fingerprint=?')
    .run(host, port, fingerprint).changes;
}

export class SessionSecurity {
  private verified?: string;
  constructor(private owner: WebContents, private signal: AbortSignal, private config: SSHConnectionConfig) {}

  async prompt(message: string, fields: LoginField[]) {
    if (fields.length > 10) throw new Error('认证字段过多，已取消连接');
    if (!fields.length) return [];
    const answer = await ask(this.owner, this.signal, this.config, { kind: 'login', message, fields });
    if (this.signal.aborted || answer.choice !== 'submit' || !Array.isArray(answer.values) ||
      answer.values.length !== fields.length || answer.values.some((v, i) =>
        typeof v !== 'string' || v.length > (fields[i].type === 'key' ? 131072 : 4096) ||
        (!fields[i].optional && !v) || v.includes('\0'))) {
      throw new Error('已取消身份验证');
    }
    return answer.values;
  }

  async verify(key: Buffer) {
    if (!Buffer.isBuffer(key) || key.length < 6) throw new Error('服务器公钥无效');
    const len = key.readUInt32BE(0);
    if (!len || len > 128 || 4 + len >= key.length) throw new Error('服务器公钥格式无效');
    const algorithm = key.toString('ascii', 4, 4 + len);
    const fingerprint = 'SHA256:' + createHash('sha256').update(key).digest('base64').replace(/=+$/, '');
    const { host, port } = this.config;
    const lookup = () => getDb().prepare('SELECT fingerprint FROM trusted_hosts WHERE host=? AND port=?')
      .get(host, port)?.fingerprint as string | undefined;
    const known = lookup();
    const previous = this.verified || known;
    const changed = '服务器指纹已变更，连接已拦截。请与管理员核实后在安全设置管理旧指纹。';
    if (previous !== fingerprint) {
      const answer = await ask(this.owner, this.signal, this.config, { kind: 'identity', algorithm, fingerprint, previous });
      // A changed key cannot be accepted via this dialog, even from a forged reply.
      if (previous) throw new Error(changed);
      if (this.signal.aborted || !['once','trust'].includes(answer.choice)) throw new Error('未信任服务器，已取消连接');
      const now = Date.now();
      if (answer.choice === 'trust') {
        getDb().prepare('INSERT OR IGNORE INTO trusted_hosts (host,port,algorithm,fingerprint,trusted_at,last_seen) VALUES (?,?,?,?,?,?)')
          .run(host, port, algorithm, fingerprint, now, now);
      }
      const concurrent = lookup();
      if (concurrent && concurrent !== fingerprint) throw new Error(changed);
    }
    if (known && known !== fingerprint) throw new Error(changed);
    this.verified = fingerprint;
    getDb().prepare('UPDATE trusted_hosts SET last_seen=? WHERE host=? AND port=? AND fingerprint=?')
      .run(Date.now(), host, port, fingerprint);
  }
}
