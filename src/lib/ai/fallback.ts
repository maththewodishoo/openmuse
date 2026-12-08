import type { ChatMessage, ChatResponse, ToolSpec } from "./client";
import { chatCompletion } from "./client";
import type { ProviderConfig } from "./providers";

export interface FallbackResult {
  readonly response: ChatResponse;
  readonly provider: ProviderConfig;
  readonly attempted: string[];
  readonly errors: { provider: string; error: string }[];
}

export async function chatWithFallback(
  providers: readonly ProviderConfig[],
  request: {
    messages: readonly ChatMessage[];
    tools?: readonly ToolSpec[];
    model?: string;
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
  },
): Promise<FallbackResult> {
  const attempted: string[] = [];
  const errors: { provider: string; error: string }[] = [];
  for (const provider of providers) {
    attempted.push(provider.id);
    try {
      const response = await chatCompletion({ provider, ...request });
      return { response, provider, attempted, errors };
    } catch (e) {
      errors.push({ provider: provider.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  throw new Error(`all providers failed: ${errors.map((e) => `${e.provider}: ${e.error}`).join("; ")}`);
}
