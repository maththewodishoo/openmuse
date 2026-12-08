import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chatCompletion, providerHealth } from "@/lib/ai/client";
import type { ProviderConfig } from "@/lib/ai/providers";

const provider: ProviderConfig = {
  id: "experiential",
  name: "Experiential Labs",
  kind: "openai-compatible",
  baseUrl: "https://api.experientiallabs.ai/v1",
  apiKey: "test-key",
  defaultModel: "claude-haiku-5.5",
  models: [],
};

describe("ai client", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses a chat completion", async () => {
    (fetch as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue(
      new Response(
        JSON.stringify({
          model: "claude-haiku-5.5",
          choices: [{ message: { content: "hello" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const r = await chatCompletion({ provider, messages: [{ role: "user", content: "hi" }] });
    expect(r.content).toBe("hello");
    expect(r.usage.totalTokens).toBe(5);
    expect(r.finishReason).toBe("stop");
  });

  it("throws on non-2xx", async () => {
    (fetch as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "bad key" } }), { status: 401 }),
    );
    await expect(chatCompletion({ provider, messages: [{ role: "user", content: "hi" }] })).rejects.toThrow(/bad key/);
  });

  it("health check ok", async () => {
    (fetch as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue(
      new Response("{}", { status: 200 }),
    );
    const h = await providerHealth(provider);
    expect(h.ok).toBe(true);
  });
});
