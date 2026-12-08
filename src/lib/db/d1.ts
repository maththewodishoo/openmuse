// Cloudflare D1-backed persistent memory for the independent runtime.
// The binding is captured in src/server.ts (Worker) or set manually (tests).
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(column?: string): Promise<T | null>;
  all<T = unknown>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

export interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatement;
  exec(sql: string): Promise<unknown>;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

let current: D1DatabaseLike | null = null;
let schemaEnsured = false;

export const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, system_prompt TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS agent_configs (agent_id TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT NOT NULL, temperature REAL, max_tokens INTEGER, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, user_id TEXT, title TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS memory (id TEXT PRIMARY KEY, scope TEXT NOT NULL, agent_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(scope, agent_id, key));
CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, agent_id TEXT NOT NULL, conversation_id TEXT, input TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', result TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tool_executions (id TEXT PRIMARY KEY, task_id TEXT, tool_name TEXT NOT NULL, input TEXT, output TEXT, error TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS providers (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, base_url TEXT NOT NULL, configured INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS models (id TEXT PRIMARY KEY, provider_id TEXT NOT NULL, slug TEXT NOT NULL, UNIQUE(provider_id, slug));
CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS usage_records (id TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT NOT NULL, prompt_tokens INTEGER NOT NULL DEFAULT 0, completion_tokens INTEGER NOT NULL DEFAULT 0, total_tokens INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY, actor TEXT, action TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_memory_scope ON memory(scope, agent_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
`;

export async function ensureSchema(): Promise<void> {
  if (schemaEnsured || !current) return;
  try {
    await current.exec(MIGRATION_SQL);
    schemaEnsured = true;
  } catch {
    // ignore; tables may already exist
    schemaEnsured = true;
  }
}

export function bindD1Database(db: D1DatabaseLike | undefined | null): void {
  current = db ?? null;
}

export function getD1(): D1DatabaseLike | null {
  return current;
}

export interface D1MemoryRow {
  id: string;
  scope: string;
  agent_id: string;
  key: string;
  value: string;
  created_at: string;
  updated_at: string;
}

import { InMemoryMemoryStore, type MemoryEntry, type MemoryStore } from "@/lib/agent/memory";

export class D1MemoryStore implements MemoryStore {
  constructor(private readonly db: D1DatabaseLike) {}

  async get(scope: MemoryEntry["scope"], agentId: string, key: string): Promise<MemoryEntry | null> {
    await ensureSchema();
    const row = await this.db
      .prepare(
        "SELECT id, scope, agent_id, key, value, created_at, updated_at FROM memory WHERE scope = ? AND agent_id = ? AND key = ?",
      )
      .bind(scope, agentId, key)
      .first<D1MemoryRow>();
    if (!row) return null;
    return {
      id: row.id,
      scope: row.scope as MemoryEntry["scope"],
      agentId: row.agent_id,
      key: row.key,
      value: row.value,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async set(
    entry: Omit<MemoryEntry, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string },
  ): Promise<MemoryEntry> {
    await ensureSchema();
    const now = new Date().toISOString();
    const id = entry.id;
    const createdAt = entry.createdAt ?? now;
    const updatedAt = entry.updatedAt ?? now;
    const existing = await this.get(entry.scope, entry.agentId, entry.key);
    if (existing) {
      await this.db
        .prepare("UPDATE memory SET value = ?, updated_at = ? WHERE scope = ? AND agent_id = ? AND key = ?")
        .bind(entry.value, updatedAt, entry.scope, entry.agentId, entry.key)
        .run();
    } else {
      await this.db
        .prepare(
          "INSERT INTO memory (id, scope, agent_id, key, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(id, entry.scope, entry.agentId, entry.key, entry.value, createdAt, updatedAt)
        .run();
    }
    const result = await this.get(entry.scope, entry.agentId, entry.key);
    if (!result) throw new Error("d1 memory set failed");
    return result;
  }

  async list(scope: MemoryEntry["scope"], agentId: string): Promise<MemoryEntry[]> {
    await ensureSchema();
    const res = await this.db
      .prepare(
        "SELECT id, scope, agent_id, key, value, created_at, updated_at FROM memory WHERE scope = ? AND agent_id = ? ORDER BY updated_at DESC",
      )
      .bind(scope, agentId)
      .all<D1MemoryRow>();
    return (res.results ?? []).map((row) => ({
      id: row.id,
      scope: row.scope as MemoryEntry["scope"],
      agentId: row.agent_id,
      key: row.key,
      value: row.value,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async search(scope: MemoryEntry["scope"], agentId: string, query: string): Promise<MemoryEntry[]> {
    await ensureSchema();
    const all = await this.list(scope, agentId);
    const q = query.toLowerCase();
    return all.filter((e) => e.value.toLowerCase().includes(q) || e.key.toLowerCase().includes(q));
  }

  async delete(scope: MemoryEntry["scope"], agentId: string, key: string): Promise<boolean> {
    await ensureSchema();
    const res = await this.db
      .prepare("DELETE FROM memory WHERE scope = ? AND agent_id = ? AND key = ?")
      .bind(scope, agentId, key)
      .run();
    return Boolean(res.success);
  }
}

export function memoryStore(): MemoryStore {
  const db = getD1();
  if (db) {
    void ensureSchema();
    return new D1MemoryStore(db);
  }
  // Fallback for non-Worker (dev/test) environments.
  return new InMemoryMemoryStore();
}
