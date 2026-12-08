import { createFileRoute } from "@tanstack/react-router";
import { type AgentKind, SPECIALIST_AGENTS } from "@/lib/agent/agents";
import { InMemoryMemoryStore } from "@/lib/agent/memory";
import { runAgent } from "@/lib/agent/runtime";
import { ToolRegistry } from "@/lib/agent/tools";
import { primaryProvider } from "@/lib/ai/router";
import { requireOwner } from "@/lib/auth/guard";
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
        }>(request);
        if (!body?.message) return Response.json({ error: "message required" }, { status: 400 });
        const kind = (body.agent ?? "coordinator") as AgentKind;
        if (!(kind in SPECIALIST_AGENTS)) return Response.json({ error: "unknown agent" }, { status: 400 });
        const registry = new ToolRegistry();
        const memory = new InMemoryMemoryStore();
        const result = await runAgent({
          agentId: kind,
          conversationId: body.conversationId ?? "default",
          userId: "owner",
          systemPrompt: SPECIALIST_AGENTS[kind],
          userMessage: body.message,
          provider: primaryProvider(),
          registry,
          memory,
        });
        return Response.json(result);
      },
    },
  },
});
