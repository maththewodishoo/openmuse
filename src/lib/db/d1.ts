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
    const all = await this.list(scope, agentId);
    const q = query.toLowerCase();
    return all.filter((e) => e.value.toLowerCase().includes(q) || e.key.toLowerCase().includes(q));
  }

  async delete(scope: MemoryEntry["scope"], agentId: string, key: string): Promise<boolean> {
    const res = await this.db
      .prepare("DELETE FROM memory WHERE scope = ? AND agent_id = ? AND key = ?")
      .bind(scope, agentId, key)
      .run();
    return Boolean(res.success);
  }
}

export function memoryStore(): MemoryStore {
  const db = getD1();
  if (db) return new D1MemoryStore(db);
  // Fallback for non-Worker (dev/test) environments.
  return new InMemoryMemoryStore();
}
