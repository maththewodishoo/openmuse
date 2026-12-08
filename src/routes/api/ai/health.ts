import { createFileRoute } from "@tanstack/react-router";
import { providerHealth } from "@/lib/ai/client";
import { allProviders } from "@/lib/ai/router";
import { requireOwner } from "@/lib/auth/guard";

export const Route = createFileRoute("/api/ai/health")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const results = await Promise.all(
          Object.values(allProviders()).map(async (p) => ({
            id: p.id,
            name: p.name,
            configured: p.id === "local" ? true : Boolean(p.apiKey),
            ...(await providerHealth(p)),
          })),
        );
        return Response.json({ providers: results });
      },
    },
  },
});
