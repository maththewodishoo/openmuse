// Memory interface for the independent agent runtime. Implementations may
// back onto D1/KV or an in-memory store (tests). No vector DB claims: search
// is substring/keyword based unless a real embedding provider is configured.
export interface MemoryEntry {
  readonly id: string;
  readonly agentId: string;
  readonly scope: "conversation" | "agent" | "user" | "project";
  readonly key: string;
  readonly value: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MemoryStore {
  get(scope: MemoryEntry["scope"], agentId: string, key: string): Promise<MemoryEntry | null>;
  set(
    entry: Omit<MemoryEntry, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string },
  ): Promise<MemoryEntry>;
  list(scope: MemoryEntry["scope"], agentId: string): Promise<MemoryEntry[]>;
  search(scope: MemoryEntry["scope"], agentId: string, query: string): Promise<MemoryEntry[]>;
  delete(scope: MemoryEntry["scope"], agentId: string, key: string): Promise<boolean>;
}

export class InMemoryMemoryStore implements MemoryStore {
  private entries = new Map<string, MemoryEntry>();
  private k(scope: string, agentId: string, key: string) {
    return `${scope}::${agentId}::${key}`;
  }
  async get(scope: MemoryEntry["scope"], agentId: string, key: string) {
    return this.entries.get(this.k(scope, agentId, key)) ?? null;
  }
  async set(entry: Omit<MemoryEntry, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }) {
    const now = new Date().toISOString();
    const existing = this.entries.get(this.k(entry.scope, entry.agentId, entry.key));
    const result: MemoryEntry = {
      ...entry,
      createdAt: entry.createdAt ?? existing?.createdAt ?? now,
      updatedAt: entry.updatedAt ?? now,
    };
    this.entries.set(this.k(entry.scope, entry.agentId, entry.key), result);
    return result;
  }
  async list(scope: MemoryEntry["scope"], agentId: string) {
    return [...this.entries.values()].filter((e) => e.scope === scope && e.agentId === agentId);
  }
  async search(scope: MemoryEntry["scope"], agentId: string, query: string) {
    const q = query.toLowerCase();
    return (await this.list(scope, agentId)).filter(
      (e) => e.value.toLowerCase().includes(q) || e.key.toLowerCase().includes(q),
    );
  }
  async delete(scope: MemoryEntry["scope"], agentId: string, key: string) {
    return this.entries.delete(this.k(scope, agentId, key));
  }
}
