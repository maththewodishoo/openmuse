import { env } from "@/lib/env";
import { type ProviderConfig, type ProviderId, providerConfigsFromEnv } from "./providers";

export function allProviders(): Record<ProviderId, ProviderConfig> {
  const e = env();
  return providerConfigsFromEnv({
    explabsApiKey: e.explabsApiKey,
    explabsBaseUrl: e.explabsBaseUrl,
    explabsModel: e.explabsModel,
    openaiApiKey: e.openaiApiKey,
    openaiBaseUrl: e.openaiBaseUrl,
    openaiModel: e.openaiModel,
    openrouterApiKey: e.openrouterApiKey,
    openrouterBaseUrl: e.openrouterBaseUrl,
    openrouterModel: e.openrouterModel,
    anthropicApiKey: e.anthropicApiKey,
    anthropicBaseUrl: e.anthropicBaseUrl,
    anthropicModel: e.anthropicModel,
    localBaseUrl: e.localBaseUrl,
    localModel: e.localModel,
  });
}

export function fallbackProviderIds(): string[] {
  const raw = env().fallbackProviders;
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function fallbackProviders(): ProviderConfig[] {
  return fallbackProviderIds()
    .map((id) => providerById(id))
    .filter((p): p is ProviderConfig => Boolean(p));
}

export function primaryProvider(): ProviderConfig {
  const e = env();
  const all = allProviders();
  const id = (e.primaryProvider as ProviderId) in all ? (e.primaryProvider as ProviderId) : "experiential";
  const p = all[id];
  if (e.primaryModel) return { ...p, defaultModel: e.primaryModel };
  return p;
}

export function configuredProviders(): ProviderConfig[] {
  return Object.values(allProviders()).filter((p) => (p.id === "local" ? true : Boolean(p.apiKey)));
}

export function providerById(id: string): ProviderConfig | undefined {
  const all = allProviders();
  return (all as Record<string, ProviderConfig>)[id];
}
