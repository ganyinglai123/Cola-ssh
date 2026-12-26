import { randomUUID } from 'node:crypto';
import type { Snippet, SnippetInfo } from '../../../shared/types/tools';
import { getDb } from '../../db/db';
import { seal, unseal } from '../secrets';

const invalid = new Error('命令已被修改或移除，请刷新命令库');
function validate(value: string, max: number, required = true) {
  if (typeof value !== 'string' || (required && !value.trim()) || value.length > max || /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(value))
    throw new Error('请输入单行文本，不包含控制字符或换行');
  return value.trim();
}
export class Snippets {
  static list() {
    return getDb().prepare('SELECT id,name,category,updated_at AS updatedAt FROM snippets ORDER BY updated_at DESC').all() as unknown as SnippetInfo[];
  }
  static async read(id: string): Promise<Snippet> {
    const item = getDb().prepare('SELECT id,name,category,command,updated_at AS updatedAt FROM snippets WHERE id=?')
      .get(id) as unknown as Snippet;
    if (!item) throw invalid;
    const secret = JSON.parse(await unseal(item.command));
    if (secret.id !== id) throw invalid;
    return { ...item, command: validate(secret.command, 2048) };
  }
  static async save(draft: Snippet) {
    const id = draft.id || randomUUID();
    const name = validate(draft.name, 100);
    const category = validate(draft.category, 60, false);
    const command = await seal(JSON.stringify({ id, command: validate(draft.command, 2048) }));
    const db = getDb();
    const updated = Math.max(Date.now(), (draft.updatedAt || 0) + 1);
    if (draft.id) {
      const result = db.prepare('UPDATE snippets SET name=?,category=?,command=?,updated_at=? WHERE id=? AND updated_at=?')
        .run(name, category, command, updated, id, draft.updatedAt);
      if (!result.changes) throw invalid;
    } else db.prepare('INSERT INTO snippets(id,name,category,command,updated_at) VALUES (?,?,?,?,?)')
      .run(id, name, category, command, updated);
    return this.list();
  }
  static remove(id: string) {
    getDb().prepare('DELETE FROM snippets WHERE id=?').run(id);
    return this.list();
  }
}
