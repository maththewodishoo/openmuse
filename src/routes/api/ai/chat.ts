import { createFileRoute } from "@tanstack/react-router";
import { chatCompletion } from "@/lib/ai/client";
import { chatWithFallback } from "@/lib/ai/fallback";
import { fallbackProviders, primaryProvider, providerById } from "@/lib/ai/router";
import { requireOwner } from "@/lib/auth/guard";
import { readJson } from "@/lib/http/json";

export const Route = createFileRoute("/api/ai/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const guard = await requireOwner(request);
        if (!guard.ok) return guard.response;
        const body = await readJson<{
          messages?: { role: string; content: string }[];
          provider?: string;
          model?: string;
          maxTokens?: number;
          temperature?: number;
        }>(request);
        if (!body?.messages?.length) return Response.json({ error: "messages required" }, { status: 400 });
        const msgs = (body.messages ?? []).map((m) => ({
          role: m.role as "system" | "user" | "assistant" | "tool",
          content: m.content,
        }));
        if (body.provider) {
          const provider = providerById(body.provider);
          if (!provider) return Response.json({ error: "unknown provider" }, { status: 400 });
          try {
            const result = await chatCompletion({
              provider,
              model: body.model,
              messages: msgs,
              maxTokens: body.maxTokens,
              temperature: body.temperature,
            });
            return Response.json(result);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return Response.json({ error: message }, { status: 502 });
          }
        }
        const providers = [primaryProvider(), ...fallbackProviders()];
        try {
          const result = await chatWithFallback(providers, {
            model: body.model,
            messages: msgs,
            maxTokens: body.maxTokens,
            temperature: body.temperature,
          });
          return Response.json({ ...result.response, provider: result.provider.id, attempted: result.attempted });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return Response.json({ error: message }, { status: 502 });
        }
      },
    },
  },
});
