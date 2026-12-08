import { ensureSchema, getD1 } from "./d1";

export interface ConversationRow {
  id: string;
  title?: string;
  createdAt: string;
  updatedAt: string;
}
export interface MessageRow {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  createdAt: string;
}
export interface TaskRow {
  id: string;
  agentId: string;
  conversationId?: string;
  input: string;
  status: string;
  result?: string;
  createdAt: string;
  updatedAt: string;
}
export interface UsageRow {
  id: string;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  createdAt: string;
}

async function db() {
  const d = getD1();
  if (d) await ensureSchema();
  return d;
}

export async function createConversation(id: string, title?: string): Promise<void> {
  const d = await db();
  if (!d) return;
  const now = new Date().toISOString();
  await d
    .prepare("INSERT OR IGNORE INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)")
    .bind(id, title ?? null, now, now)
    .run();
}

export async function addMessage(id: string, conversationId: string, role: string, content: string): Promise<void> {
  const d = await db();
  if (!d) return;
  const now = new Date().toISOString();
  await d
    .prepare("INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, conversationId, role, content, now)
    .run();
}

export async function listMessages(conversationId: string): Promise<MessageRow[]> {
  const d = await db();
  if (!d) return [];
  const res = await d
    .prepare(
      "SELECT id, conversation_id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
    )
    .bind(conversationId)
    .all<{ id: string; conversation_id: string; role: string; content: string; created_at: string }>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    conversationId: r.conversation_id,
    role: r.role,
    content: r.content,
    createdAt: r.created_at,
  }));
}

export async function upsertTask(task: TaskRow): Promise<void> {
  const d = await db();
  if (!d) return;
  await d
    .prepare(
      "INSERT INTO tasks (id, agent_id, conversation_id, input, status, result, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT(id) DO UPDATE SET status=excluded.status, result=excluded.result, updated_at=excluded.updated_at",
    )
    .bind(
      task.id,
      task.agentId,
      task.conversationId ?? null,
      task.input,
      task.status,
      task.result ?? null,
      task.createdAt,
      task.updatedAt,
    )
    .run();
}

export async function getTask(id: string): Promise<TaskRow | null> {
  const d = await db();
  if (!d) return null;
  const r = await d
    .prepare(
      "SELECT id, agent_id, conversation_id, input, status, result, created_at, updated_at FROM tasks WHERE id = ?",
    )
    .bind(id)
    .first<{
      id: string;
      agent_id: string;
      conversation_id: string | null;
      input: string;
      status: string;
      result: string | null;
      created_at: string;
      updated_at: string;
    }>();
  if (!r) return null;
  return {
    id: r.id,
    agentId: r.agent_id,
    conversationId: r.conversation_id ?? undefined,
    input: r.input,
    status: r.status,
    result: r.result ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listTasks(limit = 50): Promise<TaskRow[]> {
  const d = await db();
  if (!d) return [];
  const res = await d
    .prepare(
      "SELECT id, agent_id, conversation_id, input, status, result, created_at, updated_at FROM tasks ORDER BY created_at DESC LIMIT ?",
    )
    .bind(limit)
    .all<{
      id: string;
      agent_id: string;
      conversation_id: string | null;
      input: string;
      status: string;
      result: string | null;
      created_at: string;
      updated_at: string;
    }>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    agentId: r.agent_id,
    conversationId: r.conversation_id ?? undefined,
    input: r.input,
    status: r.status,
    result: r.result ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function recordUsage(
  u: Omit<UsageRow, "id" | "createdAt"> & { id?: string; createdAt?: string },
): Promise<void> {
  const d = await db();
  if (!d) return;
  const id = u.id ?? crypto.randomUUID();
  const now = u.createdAt ?? new Date().toISOString();
  await d
    .prepare(
      "INSERT INTO usage_records (id, provider, model, prompt_tokens, completion_tokens, total_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id, u.provider, u.model, u.promptTokens, u.completionTokens, u.totalTokens, now)
    .run();
}

export async function audit(actor: string | undefined, action: string, detail?: string): Promise<void> {
  const d = await db();
  if (!d) return;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await d
    .prepare("INSERT INTO audit_events (id, actor, action, detail, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, actor ?? null, action, detail ?? null, now)
    .run();
}
