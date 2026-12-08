// Provider definitions for the independent AI layer. Each provider knows how
// to authenticate and shape a request; the client (client.ts) performs the
// actual fetch. Keys are read from environment variables only, server-side.
export type ProviderId = "experiential" | "openai" | "openrouter" | "anthropic" | "local";

export type ProviderKind = "openai-compatible" | "anthropic";

export interface ProviderConfig {
  readonly id: ProviderId;
  readonly name: string;
  readonly kind: ProviderKind;
  readonly baseUrl: string;
  readonly apiKey: string | undefined;
  readonly defaultModel: string;
  readonly models: readonly string[];
}

export const EXPERIENTIAL_BASE_URL = "https://api.experientiallabs.ai/v1";

export function providerConfigsFromEnv(env: {
  explabsApiKey?: string;
  explabsBaseUrl?: string;
  explabsModel?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openrouterApiKey?: string;
  openrouterBaseUrl?: string;
  openrouterModel?: string;
  anthropicApiKey?: string;
  anthropicBaseUrl?: string;
  anthropicModel?: string;
  localBaseUrl?: string;
  localModel?: string;
}): Record<ProviderId, ProviderConfig> {
  return {
    experiential: {
      id: "experiential",
      name: "Experiential Labs",
      kind: "openai-compatible",
      baseUrl: (env.explabsBaseUrl ?? EXPERIENTIAL_BASE_URL).replace(/\/$/, ""),
      apiKey: env.explabsApiKey,
      defaultModel: env.explabsModel ?? "claude-haiku-5.5",
      models: [],
    },
    openai: {
      id: "openai",
      name: "OpenAI",
      kind: "openai-compatible",
      baseUrl: (env.openaiBaseUrl ?? "https://api.openai.com/v1").replace(/\/$/, ""),
      apiKey: env.openaiApiKey,
      defaultModel: env.openaiModel ?? "gpt-4o-mini",
      models: [],
    },
    openrouter: {
      id: "openrouter",
      name: "OpenRouter",
      kind: "openai-compatible",
      baseUrl: (env.openrouterBaseUrl ?? "https://openrouter.ai/api/v1").replace(/\/$/, ""),
      apiKey: env.openrouterApiKey,
      defaultModel: env.openrouterModel ?? "openai/gpt-4o-mini",
      models: [],
    },
    anthropic: {
      id: "anthropic",
      name: "Anthropic",
      kind: "anthropic",
      baseUrl: (env.anthropicBaseUrl ?? "https://api.anthropic.com/v1").replace(/\/$/, ""),
      apiKey: env.anthropicApiKey,
      defaultModel: env.anthropicModel ?? "claude-sonnet-4-20250514",
      models: [],
    },
    local: {
      id: "local",
      name: "Local / self-hosted",
      kind: "openai-compatible",
      baseUrl: (env.localBaseUrl ?? "http://localhost:11434/v1").replace(/\/$/, ""),
      apiKey: undefined,
      defaultModel: env.localModel ?? "llama3.2",
      models: [],
    },
  };
}

export function isConfigured(p: ProviderConfig): boolean {
  if (p.id === "local") return true;
  return Boolean(p.apiKey);
}
