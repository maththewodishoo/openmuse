import { createFileRoute } from "@tanstack/react-router";
import { orchestrate } from "@/lib/agent/orchestration";
import { primaryProvider } from "@/lib/ai/router";
import { requireOwner } from "@/lib/auth/guard";
import { readJson } from "@/lib/http/json";

export const Route = createFileRoute("/api/agent/orchestrate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const body = await readJson<{ task?: string }>(request);
        if (!body?.task) return Response.json({ error: "task required" }, { status: 400 });
        try {
          const result = await orchestrate(body.task, primaryProvider());
          return Response.json(result);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return Response.json({ error: message }, { status: 502 });
        }
      },
    },
  },
});
