import { anthropicAdapter } from "./anthropic.ts";
import { geminiAdapter } from "./gemini.ts";
import { llamaCppAdapter } from "./llama-cpp.ts";
import { lmStudioAdapter } from "./lm-studio.ts";
import { ollamaAdapter } from "./ollama.ts";
import { openAICompatAdapter } from "./openai-compat.ts";
import { openAIAdapter } from "./openai.ts";
import { openRouterAdapter } from "./openrouter.ts";
import { perplexityAdapter } from "./perplexity.ts";
import { vllmAdapter } from "./vllm.ts";
import { ProviderId } from "./types.ts";

export * from "./types.ts";
export * from "./fields.ts";
export * from "./detect.ts";
export * from "./session.ts";
export { parseToolArgs } from "./tool-args.ts";
export { listModels } from "./models.ts";
export { connect, reason, send } from "./send.ts";

export const PROVIDER_ORDER = Object.freeze([
  ProviderId.OpenAICompat,
  ProviderId.OpenAI,
  ProviderId.OpenRouter,
  ProviderId.Ollama,
  ProviderId.LlamaCpp,
  ProviderId.Vllm,
  ProviderId.LmStudio,
  ProviderId.Gemini,
  ProviderId.Anthropic,
  ProviderId.Perplexity,
]);

export const ADAPTERS = Object.freeze({
  [ProviderId.OpenAICompat]: openAICompatAdapter,
  [ProviderId.OpenAI]: openAIAdapter,
  [ProviderId.OpenRouter]: openRouterAdapter,
  [ProviderId.Ollama]: ollamaAdapter,
  [ProviderId.LlamaCpp]: llamaCppAdapter,
  [ProviderId.Vllm]: vllmAdapter,
  [ProviderId.LmStudio]: lmStudioAdapter,
  [ProviderId.Gemini]: geminiAdapter,
  [ProviderId.Anthropic]: anthropicAdapter,
  [ProviderId.Perplexity]: perplexityAdapter,
});

export const PROVIDER_LABELS = Object.freeze(
  Object.fromEntries(PROVIDER_ORDER.map((id) => [id, ADAPTERS[id].settings.label])),
);

const COMPAT_PROVIDER_IDS = new Set([
  ProviderId.OpenAI,
  ProviderId.OpenRouter,
  ProviderId.Ollama,
  ProviderId.LlamaCpp,
  ProviderId.Vllm,
  ProviderId.LmStudio,
]);

export const effectiveProviderId = (provider, compatProvider = "") => {
  if (provider === ProviderId.OpenAICompat && COMPAT_PROVIDER_IDS.has(compatProvider)) return compatProvider;
  return Object.values(ProviderId).includes(provider) ? provider : ProviderId.OpenAICompat;
};

export const pickAdapter = (id, compatProvider = "") => ADAPTERS[effectiveProviderId(id, compatProvider)] ?? openAICompatAdapter;

export const adapterRequirements = (id, compatProvider = "") => pickAdapter(id, compatProvider).settings.requires;

export const adapterSupportsTools = (id, compatProvider = "") => Boolean(pickAdapter(id, compatProvider).supportsTools);
