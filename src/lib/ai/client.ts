import type { ProviderConfig, ProviderId } from "./providers";

export interface ChatMessage {
  readonly role: "system" | "user" | "assistant" | "tool";
  readonly content: string;
  readonly name?: string;
  readonly tool_call_id?: string;
}

export interface ToolSpec {
  readonly name: string;
  readonly description: string;
  readonly parameters: Record<string, unknown>;
}

export interface ChatRequest {
  readonly provider: ProviderConfig;
  readonly model?: string;
  readonly messages: readonly ChatMessage[];
  readonly tools?: readonly ToolSpec[];
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export interface ToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: string;
}

export interface ChatResponse {
  readonly provider: ProviderId;
  readonly model: string;
  readonly content: string;
  readonly toolCalls: readonly ToolCall[];
  readonly finishReason: string | null;
  readonly usage: { readonly promptTokens: number; readonly completionTokens: number; readonly totalTokens: number };
  readonly raw: unknown;
}

export class AiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
    readonly provider?: ProviderId,
  ) {
    super(message);
  }
}

const DEFAULT_TIMEOUT = 60_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  external?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (external) external.addEventListener("abort", onAbort, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (external) external.removeEventListener("abort", onAbort);
  }
}

function openAiHeaders(p: ProviderConfig): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (p.apiKey) h.authorization = `Bearer ${p.apiKey}`;
  if (p.id === "openrouter") {
    h["http-referer"] = "https://openmuse.local";
    h["x-title"] = "OpenMuse";
  }
  return h;
}

function anthropicHeaders(p: ProviderConfig): Record<string, string> {
  const h: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
    "anthropic-version": "2023-06-01",
  };
  if (p.apiKey) h["x-api-key"] = p.apiKey;
  return h;
}

export async function chatCompletion(req: ChatRequest): Promise<ChatResponse> {
  const p = req.provider;
  const model = req.model ?? p.defaultModel;
  const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT;
  if (p.kind === "anthropic") return anthropicChat(p, model, req, timeoutMs);
  return openAiChat(p, model, req, timeoutMs);
}

async function openAiChat(
  p: ProviderConfig,
  model: string,
  req: ChatRequest,
  timeoutMs: number,
): Promise<ChatResponse> {
  const url = `${p.baseUrl}/chat/completions`;
  const body: Record<string, unknown> = {
    model,
    messages: req.messages.map((m) => ({
      role: m.role,
      content: m.content,
      ...(m.name ? { name: m.name } : {}),
      ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
    })),
  };
  if (req.tools?.length) {
    body.tools = req.tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters },
    }));
    body.tool_choice = "auto";
  }
  if (req.temperature !== undefined) body.temperature = req.temperature;
  if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;

  let response: Response;
  try {
    response = await fetchWithTimeout(
      url,
      { method: "POST", headers: openAiHeaders(p), body: JSON.stringify(body) },
      timeoutMs,
      req.signal,
    );
  } catch (e) {
    throw new AiError(
      "network_error",
      `Provider ${p.id} unreachable: ${e instanceof Error ? e.message : String(e)}`,
      undefined,
      p.id,
    );
  }
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const data = (json ?? {}) as Record<string, unknown>;
  if (!response.ok) {
    const err = data.error as { message?: string } | undefined;
    const msg = err?.message || (data.message as string | undefined) || text || `HTTP ${response.status}`;
    throw new AiError("provider_error", `${p.id}: ${msg}`, response.status, p.id);
  }
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const choice = (choices[0] ?? {}) as Record<string, unknown>;
  const message = (choice.message ?? {}) as Record<string, unknown>;
  const rawContent = message.content;
  const content =
    typeof rawContent === "string"
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent.map((c: unknown) => (c as { text?: string })?.text ?? "").join("")
        : "";
  const toolCallsArr = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const toolCalls: ToolCall[] = toolCallsArr.length
    ? toolCallsArr.map((tc: unknown) => {
        const t = tc as { id: string; function?: { name?: string; arguments?: string } };
        return {
          id: t.id,
          name: t.function?.name ?? "",
          arguments: t.function?.arguments ?? "{}",
        };
      })
    : [];
  const usage = (data.usage ?? {}) as Record<string, unknown>;
  return {
    provider: p.id,
    model: (data.model as string | undefined) ?? model,
    content,
    toolCalls,
    finishReason: (choice.finish_reason as string | null) ?? null,
    usage: {
      promptTokens: (usage.prompt_tokens as number) ?? 0,
      completionTokens: (usage.completion_tokens as number) ?? 0,
      totalTokens: (usage.total_tokens as number) ?? 0,
    },
    raw: json,
  };
}

async function anthropicChat(
  p: ProviderConfig,
  model: string,
  req: ChatRequest,
  timeoutMs: number,
): Promise<ChatResponse> {
  const url = `${p.baseUrl}/messages`;
  // Convert OpenAI-style messages to Anthropic format.
  const system = req.messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const messages = req.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
  const body: Record<string, unknown> = {
    model,
    max_tokens: req.maxTokens ?? 1024,
    messages,
  };
  if (system) body.system = system;
  if (req.temperature !== undefined) body.temperature = req.temperature;
  if (req.tools?.length) {
    body.tools = req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
  }

  let response: Response;
  try {
    response = await fetchWithTimeout(
      url,
      { method: "POST", headers: anthropicHeaders(p), body: JSON.stringify(body) },
      timeoutMs,
      req.signal,
    );
  } catch (e) {
    throw new AiError(
      "network_error",
      `Provider ${p.id} unreachable: ${e instanceof Error ? e.message : String(e)}`,
      undefined,
      p.id,
    );
  }
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const data = (json ?? {}) as Record<string, unknown>;
  if (!response.ok) {
    const err = data.error as { message?: string } | undefined;
    const msg = err?.message || (data.message as string | undefined) || text || `HTTP ${response.status}`;
    throw new AiError("provider_error", `${p.id}: ${msg}`, response.status, p.id);
  }
  // Anthropic content blocks
  const blocks = Array.isArray(data.content) ? data.content : [];
  const content = blocks
    .filter((b: unknown) => (b as { type?: string })?.type === "text")
    .map((b: unknown) => (b as { text?: string }).text ?? "")
    .join("");
  const toolCalls: ToolCall[] = blocks
    .filter((b: unknown) => (b as { type?: string })?.type === "tool_use")
    .map((b: unknown) => {
      const t = b as { id: string; name: string; input?: unknown };
      return { id: t.id, name: t.name, arguments: JSON.stringify(t.input ?? {}) };
    });
  const usage = (data.usage ?? {}) as Record<string, unknown>;
  return {
    provider: p.id,
    model: (data.model as string | undefined) ?? model,
    content,
    toolCalls,
    finishReason: (data.stop_reason as string | null) ?? null,
    usage: {
      promptTokens: (usage.input_tokens as number) ?? 0,
      completionTokens: (usage.output_tokens as number) ?? 0,
      totalTokens: ((usage.input_tokens as number) ?? 0) + ((usage.output_tokens as number) ?? 0),
    },
    raw: json,
  };
}

export async function providerHealth(
  p: ProviderConfig,
): Promise<{ ok: boolean; status?: number; error?: string; latencyMs: number }> {
  const start = Date.now();
  try {
    // Try a lightweight models endpoint for OpenAI-compatible; Anthropic has no simple one, so a tiny completion.
    if (p.kind === "openai-compatible") {
      const res = await fetchWithTimeout(`${p.baseUrl}/models`, { method: "GET", headers: openAiHeaders(p) }, 10_000);
      return {
        ok: res.ok,
        status: res.status,
        latencyMs: Date.now() - start,
        ...(res.ok ? {} : { error: `HTTP ${res.status}` }),
      };
    }
    // Anthropic: minimal messages request
    const res = await fetchWithTimeout(
      `${p.baseUrl}/messages`,
      {
        method: "POST",
        headers: anthropicHeaders(p),
        body: JSON.stringify({ model: p.defaultModel, max_tokens: 1, messages: [{ role: "user", content: "ping" }] }),
      },
      15_000,
    );
    return {
      ok: res.ok || res.status === 400,
      status: res.status,
      latencyMs: Date.now() - start,
      ...(res.ok ? {} : { error: `HTTP ${res.status}` }),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), latencyMs: Date.now() - start };
  }
}
