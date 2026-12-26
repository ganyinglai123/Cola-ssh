import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const connections = sqliteTable('connections', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  host: text('host').notNull(),
  port: integer('port').notNull().default(22),
  username: text('username').notNull(),
  authMethod: text('auth_method').notNull().default('password'),
  password: text('password'),
  privateKey: text('private_key'),
  passphrase: text('passphrase'),
  proxyHost: text('proxy_host'),
  proxyPort: integer('proxy_port'),
  proxyType: text('proxy_type'),
  color: text('color'),
  groupId: text('group_id'),
  sort: integer('sort').default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const groups = sqliteTable('groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  parentId: text('parent_id'),
  color: text('color'),
  sort: integer('sort').default(0),
  createdAt: integer('created_at').notNull(),
});

export const notes = sqliteTable('notes', {
  id: text('id').primaryKey(),
  connectionId: text('connection_id').notNull(),
  title: text('title').notNull(),
  content: text('content'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const quickCommands = sqliteTable('quick_commands', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  command: text('command').notNull(),
  description: text('description'),
  groupId: text('group_id'),
  executionCount: integer('execution_count').default(0),
  lastUsed: integer('last_used'),
  createdAt: integer('created_at').notNull(),
});