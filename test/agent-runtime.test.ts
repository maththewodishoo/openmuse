import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryMemoryStore } from "@/lib/agent/memory";
import { runAgent } from "@/lib/agent/runtime";
import { ToolRegistry } from "@/lib/agent/tools";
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

describe("agent runtime", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns final text when no tool calls", async () => {
    (fetch as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "done" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const registry = new ToolRegistry();
    const memory = new InMemoryMemoryStore();
    const result = await runAgent({
      agentId: "coordinator",
      conversationId: "c1",
      userId: "owner",
      systemPrompt: "you are helpful",
      userMessage: "hi",
      provider,
      registry,
      memory,
    });
    expect(result.finalText).toBe("done");
    expect(result.error).toBeUndefined();
  });

  it("executes a tool and loops", async () => {
    const fetchMock = fetch as unknown as { mockResolvedValueOnce: (v: unknown) => void };
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: { content: "", tool_calls: [{ id: "t1", function: { name: "echo", arguments: '{"x":5}' } }] },
              finish_reason: "tool_calls",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "result was 5" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const registry = new ToolRegistry();
    registry.register({
      name: "echo",
      description: "echo",
      parameters: { type: "object" },
      permission: "read",
      run: async (input: unknown) => ({ doubled: (input as { x: number }).x * 2 }),
    });
    const memory = new InMemoryMemoryStore();
    const result = await runAgent({
      agentId: "coordinator",
      conversationId: "c1",
      userId: "owner",
      systemPrompt: "you are helpful",
      userMessage: "double 5",
      provider,
      registry,
      memory,
    });
    expect(result.finalText).toBe("result was 5");
    expect(result.steps[0]?.toolCalls[0]?.name).toBe("echo");
  });
});
