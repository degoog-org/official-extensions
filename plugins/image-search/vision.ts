import {
  AUTO,
  DEFAULTS,
  host,
  PROVIDER_OPTIONS,
  REPO_RE,
  text,
  type Settings,
} from "./fields.ts";
import {
  describeImage,
  detectProvider,
  listModels,
  PROVIDER_LABELS,
  ProviderId,
} from "./providers.ts";

const LOG = "image-search";
const MAX_QUERY_CHARS = 160;
const LOOKUP_MS = 10000;

type Send = (url: string, init?: RequestInit) => Promise<Response>;
type Say = (key: string, vars?: Record<string, string | number>) => string;

interface Core {
  t: Say;
  fetch: (
    url: string,
    init?: RequestInit & { proxy?: boolean },
  ) => Promise<Response>;
}

interface Image {
  bytes: Uint8Array;
  base64: string;
  mime: string;
}

let _core: Core;
let _settings: Settings;
let _provider: string = ProviderId.Ollama;
let _inFlight = 0;

export const connect = (core: Core) => {
  _core = core;
};

const _local: Send = (url, init) => _core.fetch(url, { ...init, proxy: false });

export const prepareVision = (settings: Settings) => {
  _settings = settings;
  if (settings.provider !== AUTO) {
    _provider = settings.provider;
    return;
  }
  _provider = ProviderId.Ollama;
  void detectProvider(settings.baseUrl, settings.apiKey, _local).then(
    (id: string) => {
      _provider = id;
    },
  );
};

export const describes = () => _settings.describe;

const _fail = (code: string) => new Error(_core.t(`script.errors.${code}`));

const _prompt = (words: string) =>
  [
    _settings.prompt,
    words ? _settings.refinePrompt.replaceAll("{text}", words) : "",
  ]
    .filter(Boolean)
    .join(" ");

export const imageQuery = async (
  image: Image,
  { text: words = "", signal }: { text?: string; signal?: AbortSignal } = {},
) => {
  if (_inFlight >= _settings.maxConcurrent) throw _fail("busy");
  if (image.bytes.length > _settings.maxImageMb * 1024 * 1024)
    throw _fail("tooLarge");
  const timeout = AbortSignal.timeout(_settings.timeoutSeconds * 1000);
  let answer;
  _inFlight++;
  try {
    answer = await describeImage(
      {
        ..._settings,
        provider: _provider,
        mime: image.mime,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        send: _local,
      },
      _prompt(words),
      image.base64,
    );
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn(
      LOG,
      "describe failed",
      (err as { code?: string }).code ?? (err as Error).message,
    );
    throw _fail("describeFailed");
  } finally {
    _inFlight--;
  }
  if (answer.suspect) {
    const { provider, finish, thinking } = answer.details;
    const facts = {
      model: _settings.model,
      provider,
      finish,
      thinking,
      characters: answer.raw.length,
    };
    console.warn(
      LOG,
      "the vision model's answer doesn't look like a search query",
      JSON.stringify(facts),
    );
  }
  if (!answer.query) throw _fail("noQuery");
  return answer.query.slice(0, MAX_QUERY_CHARS);
};

const _findRankModels = async (modelHost: string) => {
  try {
    const res = await _core.fetch(
      `${modelHost}/api/models?search=clip&filter=transformers.js&sort=downloads&limit=40`,
      {
        signal: AbortSignal.timeout(LOOKUP_MS),
      },
    );
    if (!res.ok) return [];
    const list = await res.json();
    return Array.isArray(list)
      ? list
          .map((model) => model?.id)
          .filter(
            (id): id is string => typeof id === "string" && REPO_RE.test(id),
          )
      : [];
  } catch {
    return [];
  }
};

const _answer = (
  t: Say,
  options: string[],
  found: string,
  none: string,
  vars: Record<string, string | number> = {},
) => ({
  options,
  notice: options.length
    ? t(`notices.${found}`, { count: options.length, ...vars })
    : t(`notices.${none}`),
});

const _providerNamed = async (
  values: Record<string, unknown>,
  baseUrl: string,
  apiKey: string,
) => {
  const chosen = values.provider as string;
  return PROVIDER_OPTIONS.includes(chosen) && chosen !== AUTO
    ? chosen
    : detectProvider(baseUrl, apiKey, _local);
};

export const fieldOptions = async (
  key: string,
  values: Record<string, unknown> = {},
  _signal: AbortSignal | undefined,
  { t }: { t: Say },
) => {
  const baseUrl = text(values.baseUrl, DEFAULTS.baseUrl);
  const apiKey = text(values.apiKey, "");
  if (key === "provider") {
    const id = await detectProvider(baseUrl, apiKey, _local);
    return {
      options: [],
      notice: t("notices.detected", { provider: PROVIDER_LABELS[id] }),
    };
  }
  if (key === "model") {
    const provider = await _providerNamed(values, baseUrl, apiKey);
    const models = await listModels(provider, baseUrl, apiKey, _local);
    return _answer(t, models, "foundModels", "noModels", {
      provider: PROVIDER_LABELS[provider],
    });
  }
  if (key === "rankModel") {
    return _answer(
      t,
      await _findRankModels(host(values.modelHost, DEFAULTS.modelHost)),
      "foundClip",
      "noClip",
    );
  }
  return { options: [] };
};
