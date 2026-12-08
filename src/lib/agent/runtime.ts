import type { ChatMessage, ChatResponse, ToolSpec } from "@/lib/ai/client";
import { chatCompletion } from "@/lib/ai/client";
import type { ProviderConfig } from "@/lib/ai/providers";
import type { MemoryStore } from "./memory";
import { hasPermission, type ToolContext, type ToolRegistry } from "./tools";

export interface AgentRunInput {
  readonly agentId: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly systemPrompt: string;
  readonly userMessage: string;
  readonly provider: ProviderConfig;
  readonly model?: string;
  readonly registry: ToolRegistry;
  readonly memory: MemoryStore;
  readonly grantedPermissions?: readonly ("read" | "write" | "execute" | "network" | "admin")[];
  readonly maxSteps?: number;
  readonly signal?: AbortSignal;
}

export interface AgentStep {
  readonly index: number;
  readonly assistant: string;
  readonly toolCalls: { name: string; input: unknown; output: unknown; error?: string }[];
}

export interface AgentRunResult {
  readonly finalText: string;
  readonly steps: readonly AgentStep[];
  readonly usage: { promptTokens: number; completionTokens: number; totalTokens: number };
  readonly error?: string;
}

export async function runAgent(input: AgentRunInput): Promise<AgentRunResult> {
  const maxSteps = input.maxSteps ?? 8;
  const granted = input.grantedPermissions ?? ["read", "write", "execute", "network"];
  const ctx: ToolContext = {
    agentId: input.agentId,
    conversationId: input.conversationId,
    userId: input.userId,
    signal: input.signal,
  };
  const messages: ChatMessage[] = [
    { role: "system", content: input.systemPrompt },
    { role: "user", content: input.userMessage },
  ];
  const steps: AgentStep[] = [];
  const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  let finalText = "";

  for (let step = 0; step < maxSteps; step++) {
    const specs: ToolSpec[] = input.registry.toSpecs(granted).map((s) => ({
      name: s.name,
      description: s.description,
      parameters: s.parameters,
    }));
    let resp: ChatResponse;
    try {
      resp = await chatCompletion({
        provider: input.provider,
        model: input.model,
        messages,
        tools: specs.length ? specs : undefined,
        signal: input.signal,
      });
    } catch (e) {
      return { finalText, steps, usage, error: e instanceof Error ? e.message : String(e) };
    }
    usage.promptTokens += resp.usage.promptTokens;
    usage.completionTokens += resp.usage.completionTokens;
    usage.totalTokens += resp.usage.totalTokens;

    const toolCallsThisStep: AgentStep["toolCalls"] = [];
    if (resp.toolCalls.length === 0) {
      finalText = resp.content;
      steps.push({ index: step, assistant: resp.content, toolCalls: [] });
      return { finalText, steps, usage };
    }

    // Append assistant message with tool calls (OpenAI format via content + tool_calls not represented; use content placeholder).
    messages.push({ role: "assistant", content: resp.content || "" });

    for (const tc of resp.toolCalls) {
      const tool = input.registry.get(tc.name);
      let parsed: unknown = {};
      try {
        parsed = JSON.parse(tc.arguments || "{}");
      } catch {
        parsed = {};
      }
      let output: unknown = null;
      let error: string | undefined;
      if (!tool) {
        error = `unknown tool: ${tc.name}`;
      } else if (!hasPermission(granted, tool.permission)) {
        // permission check via hasPermission not imported; do simple includes
        error = `permission denied: ${tool.permission}`;
      } else {
        try {
          output = await tool.run(parsed, ctx);
        } catch (e) {
          error = e instanceof Error ? e.message : String(e);
        }
      }
      toolCallsThisStep.push({ name: tc.name, input: parsed, output, ...(error ? { error } : {}) });
      messages.push({
        role: "tool",
        content: JSON.stringify(error ? { error } : output),
        tool_call_id: tc.id,
        name: tc.name,
      });
    }
    steps.push({ index: step, assistant: resp.content, toolCalls: toolCallsThisStep });
  }

  return { finalText: finalText || "(max steps reached)", steps, usage, error: "max_steps_reached" };
}
