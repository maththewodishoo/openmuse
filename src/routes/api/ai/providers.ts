import { createFileRoute } from "@tanstack/react-router";
import { configuredProviders, primaryProvider } from "@/lib/ai/router";
import { requireOwner } from "@/lib/auth/guard";
import { readJson } from "@/lib/http/json";

export const Route = createFileRoute("/api/ai/providers")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const providers = configuredProviders().map((p) => ({
          id: p.id,
          name: p.name,
          configured: true,
          defaultModel: p.defaultModel,
        }));
        return Response.json({ providers, primary: primaryProvider().id });
      },
      POST: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        // runtime selection not persisted server-side beyond env; echo selection
        const body = await readJson<{ provider?: string; model?: string }>(request);
        return Response.json({ ok: true, provider: body?.provider, model: body?.model });
      },
    },
  },
});
