// Runtime configuration is environment-only (see .env.example). Every host
// populates process.env: Node from the environment or .env.local (loaded by
// the Vite dev server), Cloudflare from the Worker's vars and secrets with
// nodejs_compat. Read lazily inside a request, never at module scope, because
// edge runtimes inject the environment per request.
export type RuntimeMode = "opencomputer" | "independent";

export interface Env {
  readonly runtime: RuntimeMode;
  readonly apiUrl: string;
  readonly apiKey: string | undefined;
  readonly projectId: string | undefined;
  readonly environment: "development" | "production";
  readonly coordinatorAgent: string;
  readonly workerAgent: string;
  readonly ownerSecret: string;
  readonly cookieSecret: string;
  readonly agentSecret: string;
  readonly installationId: string;
  readonly appOrigin?: string;
  readonly stateStore: "fs" | "kv" | "memory";
  readonly stateDir: string;
  readonly secureCookies: boolean;
  // Independent AI providers
  readonly primaryProvider: string;
  readonly primaryModel?: string;
  readonly fallbackProviders?: string;
  readonly explabsApiKey?: string;
  readonly explabsBaseUrl?: string;
  readonly explabsModel?: string;
  readonly openaiApiKey?: string;
  readonly openaiBaseUrl?: string;
  readonly openaiModel?: string;
  readonly openrouterApiKey?: string;
  readonly openrouterBaseUrl?: string;
  readonly openrouterModel?: string;
  readonly anthropicApiKey?: string;
  readonly anthropicBaseUrl?: string;
  readonly anthropicModel?: string;
  readonly localBaseUrl?: string;
  readonly localModel?: string;
  readonly aiTimeoutMs: number;
}

let cached: Env | undefined;

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function required(name: string): string {
  const value = read(name);
  if (!value) throw new Error(`${name} is not set; run npm run setup or configure the deployment`);
  return value;
}

export function env(): Env {
  if (cached) return cached;
  const runtimeRaw = read("OPENMUSE_RUNTIME") ?? "opencomputer";
  const runtime: RuntimeMode = runtimeRaw === "independent" ? "independent" : "opencomputer";
  const apiUrlRaw = read("OPENCOMPUTER_API_URL");
  const apiUrl = new URL(apiUrlRaw ?? "https://app.opencomputer.dev").origin;
  const environment = read("OPENCOMPUTER_ENVIRONMENT") ?? "development";
  if (environment !== "development" && environment !== "production") {
    throw new Error("OPENCOMPUTER_ENVIRONMENT must be development or production");
  }
  const stateStore = read("OPENMUSE_STATE_STORE") ?? "fs";
  if (stateStore !== "fs" && stateStore !== "kv" && stateStore !== "memory") {
    throw new Error("OPENMUSE_STATE_STORE must be fs, kv or memory");
  }
  const ownerSecret = required("OPENMUSE_OWNER_SECRET");
  const cookieSecret = required("OPENMUSE_COOKIE_SECRET");
  const agentSecret = required("OPENMUSE_AGENT_SECRET");
  if (ownerSecret.length < 16 || cookieSecret.length < 32 || agentSecret.length < 32) {
    throw new Error("OPENMUSE_* secrets are too short; generate them with npm run setup");
  }
  const appOrigin = read("OPENMUSE_APP_ORIGIN");
  const coordinatorAgent = read("OPENMUSE_COORDINATOR_AGENT") ?? "openmuse-dev";
  const apiKey = read("OPENCOMPUTER_API_KEY");
  const projectId = read("OPENCOMPUTER_PROJECT_ID");
  if (runtime === "opencomputer" && (!apiKey || !projectId)) {
    // In opencomputer mode these are required; surface a clear error.
    if (!apiKey) throw new Error("OPENCOMPUTER_API_KEY is not set; run npm run setup or configure the deployment");
    if (!projectId)
      throw new Error("OPENCOMPUTER_PROJECT_ID is not set; run npm run setup or configure the deployment");
  }
  const timeoutRaw = read("OPENMUSE_AI_TIMEOUT_MS");
  const aiTimeoutMs = timeoutRaw ? Number(timeoutRaw) : 60_000;
  cached = {
    runtime,
    apiUrl,
    apiKey,
    projectId,
    environment,
    coordinatorAgent,
    workerAgent: read("OPENMUSE_WORKER_AGENT") ?? `${coordinatorAgent}--topic-worker`,
    ownerSecret,
    cookieSecret,
    agentSecret,
    installationId: read("OPENMUSE_INSTALLATION_ID") ?? "default",
    ...(appOrigin ? { appOrigin: new URL(appOrigin).origin } : {}),
    stateStore,
    stateDir: read("OPENMUSE_STATE_DIR") ?? ".openmuse",
    secureCookies: read("OPENMUSE_ALLOW_INSECURE_COOKIES") !== "1",
    primaryProvider: read("OPENMUSE_PRIMARY_PROVIDER") ?? "experiential",
    ...(read("OPENMUSE_PRIMARY_MODEL") ? { primaryModel: read("OPENMUSE_PRIMARY_MODEL") } : {}),
    ...(read("OPENMUSE_FALLBACK_PROVIDERS") ? { fallbackProviders: read("OPENMUSE_FALLBACK_PROVIDERS") } : {}),
    explabsApiKey: read("EXPLABS_API_KEY"),
    ...(read("EXPLABS_BASE_URL") ? { explabsBaseUrl: read("EXPLABS_BASE_URL") } : {}),
    ...(read("EXPLABS_MODEL") ? { explabsModel: read("EXPLABS_MODEL") } : {}),
    openaiApiKey: read("OPENAI_API_KEY"),
    ...(read("OPENAI_BASE_URL") ? { openaiBaseUrl: read("OPENAI_BASE_URL") } : {}),
    ...(read("OPENAI_MODEL") ? { openaiModel: read("OPENAI_MODEL") } : {}),
    openrouterApiKey: read("OPENROUTER_API_KEY"),
    ...(read("OPENROUTER_BASE_URL") ? { openrouterBaseUrl: read("OPENROUTER_BASE_URL") } : {}),
    ...(read("OPENROUTER_MODEL") ? { openrouterModel: read("OPENROUTER_MODEL") } : {}),
    anthropicApiKey: read("ANTHROPIC_API_KEY"),
    ...(read("ANTHROPIC_BASE_URL") ? { anthropicBaseUrl: read("ANTHROPIC_BASE_URL") } : {}),
    ...(read("ANTHROPIC_MODEL") ? { anthropicModel: read("ANTHROPIC_MODEL") } : {}),
    ...(read("LOCAL_MODEL_BASE_URL") ? { localBaseUrl: read("LOCAL_MODEL_BASE_URL") } : {}),
    ...(read("LOCAL_MODEL") ? { localModel: read("LOCAL_MODEL") } : {}),
    aiTimeoutMs,
  };
  return cached;
}

/** Test seam: forget the cached environment. */
export function resetEnvCache(): void {
  cached = undefined;
}
