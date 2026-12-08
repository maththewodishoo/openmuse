import { createFileRoute } from "@tanstack/react-router";
import { requireOwner } from "@/lib/auth/guard";
import { getTask, listTasks, upsertTask } from "@/lib/db/persistence";
import { readJson } from "@/lib/http/json";

export const Route = createFileRoute("/api/tasks")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const url = new URL(request.url);
        const id = url.searchParams.get("id");
        if (id) {
          const t = await getTask(id);
          if (!t) return Response.json({ error: "not_found" }, { status: 404 });
          return Response.json(t);
        }
        return Response.json({ tasks: await listTasks() });
      },
      POST: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const body = await readJson<{
          id: string;
          agentId: string;
          conversationId?: string;
          input: string;
          status?: string;
          result?: string;
        }>(request);
        if (!body?.id || !body.agentId || !body.input) return Response.json({ error: "invalid" }, { status: 400 });
        const now = new Date().toISOString();
        await upsertTask({
          id: body.id,
          agentId: body.agentId,
          conversationId: body.conversationId,
          input: body.input,
          status: body.status ?? "queued",
          result: body.result,
          createdAt: now,
          updatedAt: now,
        });
        return Response.json({ ok: true });
      },
    },
  },
});
