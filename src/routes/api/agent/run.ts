import { createFileRoute } from "@tanstack/react-router";
import { type AgentKind, SPECIALIST_AGENTS } from "@/lib/agent/agents";
import { browserToolset } from "@/lib/agent/browser-tools";
import { runAgent } from "@/lib/agent/runtime";
import { ToolRegistry } from "@/lib/agent/tools";
import { fallbackProviders, primaryProvider } from "@/lib/ai/router";
import { requireOwner } from "@/lib/auth/guard";
import { memoryStore } from "@/lib/db/d1";
import { audit, recordUsage, upsertTask } from "@/lib/db/persistence";
import { readJson } from "@/lib/http/json";

export const Route = createFileRoute("/api/agent/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const body = await readJson<{
          agent?: string;
          message?: string;
          conversationId?: string;
          provider?: string;
        }>(request);
        if (!body?.message) return Response.json({ error: "message required" }, { status: 400 });
        const kind = (body.agent ?? "coordinator") as AgentKind;
        if (!(kind in SPECIALIST_AGENTS)) return Response.json({ error: "unknown agent" }, { status: 400 });
        const registry = new ToolRegistry();
        for (const t of browserToolset()) registry.register(t);
        const memory = memoryStore();
        const providers = [primaryProvider(), ...fallbackProviders()];
        const provider = providers[0] ?? primaryProvider();
        const taskId = crypto.randomUUID();
        const now = new Date().toISOString();
        await upsertTask({
          id: taskId,
          agentId: kind,
          conversationId: body.conversationId,
          input: body.message,
          status: "running",
          createdAt: now,
          updatedAt: now,
        });
        await audit("owner", "agent.run", `${kind}: ${body.message.slice(0, 120)}`);
        // Run the agent using the primary provider; fallback is available for direct chat.
        const result = await runAgent({
          agentId: kind,
          conversationId: body.conversationId ?? "default",
          userId: "owner",
          systemPrompt: SPECIALIST_AGENTS[kind],
          userMessage: body.message,
          provider,
          registry,
          memory,
        });
        await upsertTask({
          id: taskId,
          agentId: kind,
          conversationId: body.conversationId,
          input: body.message,
          status: result.error ? "failed" : "completed",
          result: result.finalText,
          createdAt: now,
          updatedAt: new Date().toISOString(),
        });
        await recordUsage({
          provider: provider.id,
          model: provider.defaultModel,
          promptTokens: result.usage.promptTokens,
          completionTokens: result.usage.completionTokens,
          totalTokens: result.usage.totalTokens,
        });
        return Response.json({ ...result, taskId, providersAttempted: providers.map((p) => p.id) });
      },
    },
  },
});
