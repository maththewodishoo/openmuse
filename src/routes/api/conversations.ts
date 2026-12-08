import { createFileRoute } from "@tanstack/react-router";
import { requireOwner } from "@/lib/auth/guard";
import { addMessage, createConversation, listMessages } from "@/lib/db/persistence";
import { readJson } from "@/lib/http/json";

export const Route = createFileRoute("/api/conversations")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const url = new URL(request.url);
        const id = url.searchParams.get("id");
        if (!id) return Response.json({ error: "id required" }, { status: 400 });
        return Response.json({ messages: await listMessages(id) });
      },
      POST: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const body = await readJson<{
          id: string;
          title?: string;
          message?: { id: string; role: string; content: string };
        }>(request);
        if (!body?.id) return Response.json({ error: "id required" }, { status: 400 });
        await createConversation(body.id, body.title);
        if (body.message) await addMessage(body.message.id, body.id, body.message.role, body.message.content);
        return Response.json({ ok: true });
      },
    },
  },
});
