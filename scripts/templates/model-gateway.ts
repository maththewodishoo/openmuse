// Template for opencomputer/agents/topic-worker/tools/model-gateway.ts,
// copied by scripts/prepare-agent.mjs. Kept here because the connection
// origin must be a literal the OpenComputer compiler can read, and because
// the tool belongs in one agent's tools/ directory (tool names are unique per
// project, and doctor rejects tools declared outside tools/).
//
// What this is: OpenComputer runs the agents' own model loop, and its
// `useModel` accepts only `openrouter/<provider>/<model>` strings or the
// native `openai` provider for a connected Codex account. It has no base-URL
// setting, so the session's inference cannot be routed through a third-party
// gateway. This tool is the supported way to reach one: an optional outbound
// request the worker can make when the owner configured it. It does not
// replace the session model and never fakes a model response.
//
// Configuration (server-side only; never in agent source or the browser):
//   OPENMUSE_MODEL_GATEWAY=experiential   enables the tool (absent: disabled)
//   EXPLABS_API_KEY=<xpl_...>             managed secret, sent as a Bearer token
//   EXPLABS_MODEL=<slug>                  optional default model
// The key lives in OpenComputer's managed secrets, so its plaintext is not in
// source, prompts, logs, deployment manifests or API responses.
import { bearer, type DataValue, defineConnection, defineTool, useSecret } from "@opencomputer/agent";

// `GET /v1/models` on this host lists every slug the key can call. This is
// only the fallback; EXPLABS_MODEL or the tool's `model` argument overrides it.
const DEFAULT_MODEL = "claude-haiku-5.5";
const MAX_PROMPT_CHARS = 24_000;
const MAX_OUTPUT_TOKENS = 8_192;

// OpenComputer checks the origin, path prefix and method before sending, and
// attaches the credential itself. The origin is a literal by contract, so a
// different gateway host would be a source edit, not an environment change.
export const modelGateway = defineConnection({
  id: "experiential-labs",
  origin: "https://api.experientiallabs.ai",
  methods: ["POST"],
  pathPrefix: "/v1/",
  headers: {
    Authorization: bearer(useSecret("EXPLABS_API_KEY")),
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

// The agent runtime exposes runtime variables as environment variables. Read
// them through globalThis so a runtime without `process` leaves the gateway
// off instead of failing the worker's render.
function runtimeVariable(name: string): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return (env?.[name] ?? "").trim();
}

// A runtime variable, not the secret: managed secrets never reach the agent's
// environment, and absence must mean "off" so an existing installation keeps
// exactly the behavior it had before this tool existed.
export const gatewayEnabled = runtimeVariable("OPENMUSE_MODEL_GATEWAY").toLowerCase() === "experiential";

export const askModel = defineTool({
  name: "ask_model",
  description:
    "Send one self-contained prompt to an optional Experiential Labs gateway model and return its text. The model has no access to this session, its files, its notes or its history, so put everything it needs in the prompt. Use it for a second opinion or a draft, not for facts about this session. A failed call means the gateway is unavailable; continue without it and say so.",
  input: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        description: "The complete prompt, up to 24000 characters. Include the context the model needs.",
      },
      system: { type: "string", description: "Optional system instruction for the model." },
      model: {
        type: "string",
        description: `Optional gateway model slug; defaults to EXPLABS_MODEL or ${DEFAULT_MODEL}.`,
      },
      maxTokens: { type: "integer", minimum: 1, maximum: MAX_OUTPUT_TOKENS },
    },
    required: ["prompt"],
    additionalProperties: false,
  },
  async run({ input, signal }) {
    const prompt = typeof input.prompt === "string" ? input.prompt.trim() : "";
    if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
      throw new Error(`prompt must be 1-${MAX_PROMPT_CHARS} characters`);
    }
    const system = typeof input.system === "string" ? input.system.trim() : "";
    const requested = typeof input.model === "string" ? input.model.trim() : "";
    const model = requested || runtimeVariable("EXPLABS_MODEL") || DEFAULT_MODEL;
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(model)) {
      throw new Error("model must be a gateway model slug (letters, digits, dot, underscore, colon, dash)");
    }
    const maxTokens =
      typeof input.maxTokens === "number" && Number.isInteger(input.maxTokens)
        ? Math.min(Math.max(input.maxTokens, 1), MAX_OUTPUT_TOKENS)
        : 1_024;
    const messages = [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: prompt }];

    let response: Response;
    try {
      response = await modelGateway.fetch("/v1/chat/completions", {
        method: "POST",
        signal,
        body: JSON.stringify({ model, messages, max_tokens: maxTokens }),
      });
    } catch (error) {
      return {
        ok: false,
        error: "gateway_unreachable",
        detail: error instanceof Error ? error.message : "the request failed",
      } as DataValue;
    }

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (!response.ok) {
      // The gateway's own error message; no request headers are echoed.
      return {
        ok: false,
        error: "gateway_error",
        status: response.status,
        detail: errorMessage(body) || response.statusText || "the gateway refused the request",
      } as DataValue;
    }

    const text = completionText(body);
    if (!text) {
      return { ok: false, error: "empty_completion", status: response.status } as DataValue;
    }
    const reportedModel = stringAt(body, ["model"]);
    const usage = objectAt(body, ["usage"]);
    return {
      ok: true,
      model: reportedModel || model,
      text,
      ...(usage ? { usage: usage as DataValue } : {}),
      note: "Gateway output, not the session model's own reasoning; verify it before relying on it.",
    } as DataValue;
  },
});

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringAt(value: unknown, path: readonly string[]): string | null {
  let current: unknown = value;
  for (const key of path) {
    const next = record(current)?.[key];
    current = next;
  }
  return typeof current === "string" ? current : null;
}

function objectAt(value: unknown, path: readonly string[]): Record<string, unknown> | null {
  let current: unknown = value;
  for (const key of path) {
    current = record(current)?.[key];
  }
  return record(current);
}

// OpenAI Chat Completions: choices[0].message.content is a string or, for
// multimodal replies, an array of parts with a `text` field.
function completionText(body: unknown): string {
  const choices = record(body)?.choices;
  if (!Array.isArray(choices)) return "";
  const content = record(record(choices[0])?.message)?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof record(part)?.text === "string" ? (record(part)?.text as string) : ""))
      .join("")
      .trim();
  }
  return "";
}

function errorMessage(body: unknown): string {
  const message = stringAt(body, ["error", "message"]);
  return message ? message.slice(0, 400) : "";
}
