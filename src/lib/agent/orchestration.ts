import type { ProviderConfig } from "@/lib/ai/providers";
import { primaryProvider } from "@/lib/ai/router";
import { memoryStore } from "@/lib/db/d1";
import { type AgentKind, SPECIALIST_AGENTS } from "./agents";
import { browserToolset } from "./browser-tools";
import { InMemoryMemoryStore } from "./memory";
import { runAgent } from "./runtime";
import { ToolRegistry } from "./tools";

export interface OrchestrationStep {
  readonly agent: AgentKind;
  readonly task: string;
  readonly result: string;
  readonly error?: string;
  readonly usage: { promptTokens: number; completionTokens: number; totalTokens: number };
}

export interface OrchestrationResult {
  readonly plan: { agent: AgentKind; task: string }[];
  readonly steps: OrchestrationStep[];
  readonly synthesis: string;
}

const PLAN_PROMPT = `You are a coordinator. Decompose the user's request into 2-5 subtasks, each assigned to one specialist agent: research, coding, browser-research, writing, data-analysis, automation. Reply ONLY as JSON array: [{"agent":"research","task":"..."}]. No prose.`;

export async function orchestrate(
  userTask: string,
  provider: ProviderConfig = primaryProvider(),
): Promise<OrchestrationResult> {
  // 1. Plan
  const planRegistry = new ToolRegistry();
  const planMemory = new InMemoryMemoryStore();
  const planResult = await runAgent({
    agentId: "coordinator",
    conversationId: "orchestrate",
    userId: "owner",
    systemPrompt: PLAN_PROMPT,
    userMessage: userTask,
    provider,
    registry: planRegistry,
    memory: planMemory,
    maxSteps: 2,
  });
  let plan: { agent: AgentKind; task: string }[] = [];
  try {
    const parsed = JSON.parse(planResult.finalText);
    if (Array.isArray(parsed))
      plan = parsed.filter((p) => p && typeof p.agent === "string" && typeof p.task === "string");
  } catch {
    plan = [{ agent: "research", task: userTask }];
  }
  if (plan.length === 0) plan = [{ agent: "research", task: userTask }];

  // 2. Execute each (parallel where independent)
  const steps: OrchestrationStep[] = await Promise.all(
    plan.map(async (p) => {
      const kind = (p.agent in SPECIALIST_AGENTS ? p.agent : "research") as AgentKind;
      const registry = new ToolRegistry();
      for (const t of browserToolset()) registry.register(t);
      const memory = memoryStore();
      const r = await runAgent({
        agentId: kind,
        conversationId: "orchestrate",
        userId: "owner",
        systemPrompt: SPECIALIST_AGENTS[kind],
        userMessage: p.task,
        provider,
        registry,
        memory,
      });
      return { agent: kind, task: p.task, result: r.finalText, ...(r.error ? { error: r.error } : {}), usage: r.usage };
    }),
  );

  // 3. Synthesize
  const synthesisPrompt = `Synthesize these agent results into one coherent answer for the original task: ${userTask}\n\n${steps.map((s) => `## ${s.agent}\n${s.result}`).join("\n\n")}`;
  const synthRegistry = new ToolRegistry();
  const synthMemory = new InMemoryMemoryStore();
  const synth = await runAgent({
    agentId: "coordinator",
    conversationId: "orchestrate",
    userId: "owner",
    systemPrompt: "You are the coordinator. Synthesize specialist results into a final answer.",
    userMessage: synthesisPrompt,
    provider,
    registry: synthRegistry,
    memory: synthMemory,
    maxSteps: 2,
  });

  return { plan, steps, synthesis: synth.finalText };
}
