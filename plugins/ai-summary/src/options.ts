import {
  DetectSource,
  effectiveProviderId,
  forgetDetection,
  listModels,
  PROVIDER_LABELS,
  PROVIDER_ORDER,
  sniffProvider,
} from "../providers/index.ts";
import { parseSettings } from "./settings.ts";

const _detectProvider = async (settings, t) => {
  forgetDetection(settings.baseUrl);
  const { id, origin, source } = await sniffProvider(
    settings.baseUrl,
    settings.apiKey,
  );
  const options = PROVIDER_ORDER.map((value) => ({
    value,
    label: PROVIDER_LABELS[value],
  }));
  if (source === DetectSource.Fallback)
    return { options, notice: t("notices.unknown", { origin }) };
  const found = settings.baseUrl.trim() ? "detected" : "detectedDefault";
  return {
    options,
    value: id,
    notice: t(`notices.${found}`, { provider: PROVIDER_LABELS[id], origin }),
  };
};

const _fetchModels = async (settings, t) => {
  const id = effectiveProviderId(
    settings.provider,
    settings.openAICompatProvider,
  );
  const options = await listModels(id, settings);
  const found = options.length ? "models" : "noModels";
  return {
    options,
    notice: t(`notices.${found}`, {
      count: options.length,
      provider: PROVIDER_LABELS[id],
    }),
  };
};

const LOOKUPS = { provider: _detectProvider, model: _fetchModels };

export const fieldOptions = async (key, values, _signal, { t }) =>
  LOOKUPS[key]?.(parseSettings(values ?? {}), t) ?? { options: [] };
