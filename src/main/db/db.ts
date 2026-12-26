import { DatabaseSync } from 'node:sqlite';
import { app } from 'electron';
import path from 'node:path';

let database: DatabaseSync | undefined;

// Never keep a SQLite transaction open across a keychain prompt or other await.
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function getDb(): DatabaseSync {
  if (database) return database;
  const db = new DatabaseSync(path.join(app.getPath('userData'), 'cola-ssh.db'));
  try {
    db.exec('PRAGMA busy_timeout = 4000; PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON; PRAGMA foreign_keys = ON;');
    transaction(db, () => {
      db.exec(`
    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER NOT NULL DEFAULT 22,
      username TEXT NOT NULL,
      auth_method TEXT NOT NULL DEFAULT 'password',
      password TEXT,
      private_key TEXT,
      passphrase TEXT,
      proxy_host TEXT,
      proxy_port INTEGER,
      proxy_type TEXT,
      color TEXT,
      group_id TEXT,
      sort INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      parent_id TEXT,
      color TEXT,
      sort INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      connection_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quick_commands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      command TEXT NOT NULL,
      description TEXT,
      group_id TEXT,
      execution_count INTEGER DEFAULT 0,
      last_used INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trusted_hosts (
      host TEXT NOT NULL, port INTEGER NOT NULL, algorithm TEXT NOT NULL,
      fingerprint TEXT NOT NULL, trusted_at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
      PRIMARY KEY(host, port)
    );
    CREATE TABLE IF NOT EXISTS snippets (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT,
      command TEXT NOT NULL, updated_at INTEGER NOT NULL
    );
      `);
      const columns = new Set(db.prepare('PRAGMA table_info(connections)').all().map(c => c.name));
      for (const [name, type] of [
        ['credentials', 'TEXT'],
        ['credential_flags', 'INTEGER NOT NULL DEFAULT 0'],
        ['proxy_user', 'TEXT'],
      ]) {
        if (!columns.has(name)) db.exec('ALTER TABLE connections ADD COLUMN ' + name + ' ' + type);
      }
    });
    database = db;
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function closeDb() {
  database?.close();
  database = undefined;
}
