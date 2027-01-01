import { ProviderId, PROVIDER_LABELS } from "./providers.ts";

export const AUTO = "auto";

const DEFAULT_CHECKSUMS = [
  "transformers.min.js 1475fd440e9932ab206682ee42cb18f6097403e9ee77ea62084c592d0f83597d",
  "ort-wasm-simd-threaded.mjs c57ca56328877353a575e51bbca6f18450027d6c9bf2307a2cb2c41363b4de9f",
  "ort-wasm-simd-threaded.wasm 06ba057753da3847e4c24f02d91ab133455b0817c69a44993a9a53a2146df9e3",
  "ort-wasm-simd-threaded.jsep.mjs c2f80e915e9df63289788a99d434d8c4e00e64e9c1f030f4b80b022458dd2c99",
  "ort-wasm-simd-threaded.jsep.wasm 62ff86b2f2fa3a79eb87a7e4720e8ea9051942bf975f314181bf7dcef2feac06",
  "ort-wasm-simd-threaded.jspi.mjs 6b37a3974dbd96a752fdc1805e1bdc2dca3ead7e380703c092240c2352c71dbf",
  "ort-wasm-simd-threaded.jspi.wasm 173146c55eb8c7e01f8be3f7b7376fbde14118d91607583ab7caf4feac98e59c",
  "ort-wasm-simd-threaded.asyncify.mjs 0966b6105cd936744498aa60df7a22cbd47af3374dbc64a9ab561c08a71e3611",
  "ort-wasm-simd-threaded.asyncify.wasm 49871f5a4409519797e127440868a6d1923339d9185907f301a5b2a1d90af082",
].join("\n");

const DEFAULT_PROMPT =
  "Write one short image-search query (2 to 8 words) that would find this exact image or near copies of it online. If you recognise a specific named thing (artwork and artist, landmark, product model, species or breed, a famous photo), use its proper name. Answer as JSON with a single field named query.";
const DEFAULT_REFINE_PROMPT =
  'The user also wants: "{text}". Include that in the query.';

export const DTYPE_SUFFIX = {
  fp32: "",
  fp16: "_fp16",
  q8: "_quantized",
  int8: "_int8",
  uint8: "_uint8",
  q4: "_q4",
  q4f16: "_q4f16",
  bnb4: "_bnb4",
};
export const DTYPES = Object.keys(DTYPE_SUFFIX);
export const DEVICES = [AUTO, "webgpu", "wasm"];
export const WEAK_MODES = ["bottom", "hide", "keep"];
export const PROVIDER_OPTIONS = [AUTO, ...Object.values(ProviderId)];
export const REPO_RE = /^[\w.-]+\/[\w.-]+$/;
export const REV_RE = /^[\w.-]{1,64}$/;
export const VERSION_RE = /^[\w.+-]{1,64}$/;

export const DEFAULTS = {
  baseUrl: "http://localhost:11434",
  provider: AUTO,
  model: "qwen3.5:4b",
  apiKey: "",
  timeoutSeconds: 60,
  prompt: DEFAULT_PROMPT,
  refinePrompt: DEFAULT_REFINE_PROMPT,
  maxImageMb: 6,
  maxConcurrent: 2,
  describe: true,
  rank: true,
  rankModel: "Xenova/clip-vit-base-patch32",
  rankRevision: "d15189d7028b43f1d3e65039190477f6af591c2a",
  device: AUTO,
  gpuDtype: "fp16",
  wasmDtype: "q8",
  weakMatches: "bottom",
  matchThreshold: 75,
  sameThreshold: 90,
  textWeight: 2,
  batchSize: 8,
  fetchConcurrency: 12,
  modelHost: "https://huggingface.co",
  runtimeHost: "https://cdn.jsdelivr.net/npm",
  transformersVersion: "4.3.0",
  ortVersion: "",
  checksums: DEFAULT_CHECKSUMS,
};

const VISION = "fieldsets.vision";
const RANKING = "fieldsets.ranking";
const RUNTIME = "fieldsets.runtime";
const DESCRIBE_ON = { key: "describe", equals: "true" };
const RANK_ON = { key: "rank", equals: "true" };

const _labelled = (group: string, options: string[]) =>
  options.map((option) => `options.${group}.${option}`);
const PROVIDER_CHOICES = PROVIDER_OPTIONS.map((id) =>
  id === AUTO || id === ProviderId.OpenAICompat
    ? `options.provider.${id}`
    : PROVIDER_LABELS[id],
);

export const FIELDS = [
  {
    key: "transparency",
    label: "Where the image goes",
    type: "info",
    description:
      "degoog sends the image from the visitor's browser to this server. With Turn images into a search query on, the server passes it straight to the vision model below and doesn't store it. Text engines only see the query the model writes. Engines that search by image get the picture itself, and each one says so in its own settings. Ranking runs in the visitor's browser. This server downloads the ranking model and runtime once from the hosts below, and browsers load them from this instance.",
  },
  {
    key: "describe",
    label: "Turn images into a search query",
    type: "toggle",
    default: "true",
    description:
      "Your vision model writes a query for each image, and degoog runs it through your normal image engines next to the engines that search by image.",
  },
  {
    key: "rank",
    label: "Re-rank results by how they look",
    type: "toggle",
    default: "true",
    description:
      "The visitor's browser compares every result with the image and reorders them.",
  },
  {
    key: "baseUrl",
    label: "Vision model URL",
    type: "url",
    default: DEFAULTS.baseUrl,
    placeholder: DEFAULTS.baseUrl,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
    description:
      "Ollama, llama.cpp, LM Studio, vLLM or any OpenAI-compatible server.",
  },
  {
    key: "provider",
    label: "Provider",
    type: "select",
    default: AUTO,
    options: PROVIDER_OPTIONS,
    optionLabels: PROVIDER_CHOICES,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
    optionsFrom: {
      dependsOn: ["baseUrl", "apiKey"],
      refreshLabel: "options.detect",
    },
  },
  {
    key: "model",
    label: "Model",
    type: "text",
    required: true,
    default: DEFAULTS.model,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
    description:
      "It has to accept images, for example qwen3.5:4b or gemma4:e4b.",
    optionsFrom: {
      dependsOn: ["baseUrl", "provider", "apiKey"],
      refreshLabel: "options.fetchModels",
    },
  },
  {
    key: "apiKey",
    label: "API key",
    type: "password",
    secret: true,
    placeholder: "Leave blank for local servers",
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
  },
  {
    key: "prompt",
    label: "Prompt",
    type: "textarea",
    default: DEFAULTS.prompt,
    advanced: true,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
    description:
      "The server sends this with every image. Keep the last sentence. It makes the model answer with a query field.",
  },
  {
    key: "refinePrompt",
    label: "Prompt when the visitor adds words",
    type: "textarea",
    default: DEFAULTS.refinePrompt,
    advanced: true,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
    description:
      "The server adds this when the visitor types words next to the image. {text} becomes those words.",
  },
  {
    key: "timeoutSeconds",
    label: "Timeout in seconds",
    type: "number",
    min: "5",
    max: "600",
    default: String(DEFAULTS.timeoutSeconds),
    advanced: true,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
  },
  {
    key: "maxImageMb",
    label: "Largest image accepted, in MB",
    type: "number",
    min: "1",
    max: "50",
    default: String(DEFAULTS.maxImageMb),
    advanced: true,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
  },
  {
    key: "maxConcurrent",
    label: "Images described at once",
    type: "number",
    min: "1",
    max: "32",
    default: String(DEFAULTS.maxConcurrent),
    advanced: true,
    fieldset: VISION,
    visibleWhen: DESCRIBE_ON,
    description:
      "While this many are running, new image searches skip the query and say the model is busy.",
  },
  {
    key: "rankModel",
    label: "Ranking model",
    type: "text",
    default: DEFAULTS.rankModel,
    placeholder: "owner/repo",
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description:
      "A CLIP model in transformers.js ONNX format. Bigger models are more accurate, but slower to download and run. Find models lists them.",
    optionsFrom: {
      dependsOn: ["modelHost"],
      refreshLabel: "options.findModels",
    },
  },
  {
    key: "rankRevision",
    label: "Ranking model revision",
    type: "text",
    default: DEFAULTS.rankRevision,
    placeholder: "main",
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description:
      "Branch, tag or commit. The default is a pinned commit of the default model. Leave it blank or pick another model to use the latest commit on main.",
  },
  {
    key: "weakMatches",
    label: "Results that don't look like the image",
    type: "select",
    default: DEFAULTS.weakMatches,
    options: WEAK_MODES,
    optionLabels: _labelled("weakMatches", WEAK_MODES),
    fieldset: RANKING,
    visibleWhen: RANK_ON,
  },
  {
    key: "matchThreshold",
    label: "Match threshold, in percent",
    type: "range",
    min: "0",
    max: "100",
    step: "1",
    default: String(DEFAULTS.matchThreshold),
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description: "Results below this similarity count as not matching.",
  },
  {
    key: "sameThreshold",
    label: "Same image threshold, in percent",
    type: "range",
    min: "0",
    max: "100",
    step: "1",
    default: String(DEFAULTS.sameThreshold),
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description:
      "How close a result's fingerprint has to be to your image to get the Same image badge. It catches resized and recompressed copies, not crops.",
  },
  {
    key: "textWeight",
    label: "Weight of typed words",
    type: "number",
    min: "0",
    max: "10",
    step: "0.1",
    default: String(DEFAULTS.textWeight),
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description:
      "How much the words typed next to the image count when ordering results. 0 ignores them.",
  },
  {
    key: "device",
    label: "Run on",
    type: "select",
    default: DEFAULTS.device,
    options: DEVICES,
    optionLabels: _labelled("device", DEVICES),
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
  },
  {
    key: "gpuDtype",
    label: "WebGPU precision",
    type: "select",
    default: DEFAULTS.gpuDtype,
    options: DTYPES,
    optionLabels: _labelled("dtype", DTYPES),
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description:
      "The model needs this file, for example onnx/vision_model_fp16.onnx.",
  },
  {
    key: "wasmDtype",
    label: "WebAssembly precision",
    type: "select",
    default: DEFAULTS.wasmDtype,
    options: DTYPES,
    optionLabels: _labelled("dtype", DTYPES),
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description:
      "The model needs this file, for example onnx/vision_model_quantized.onnx.",
  },
  {
    key: "batchSize",
    label: "Images ranked per batch",
    type: "number",
    min: "1",
    max: "64",
    default: String(DEFAULTS.batchSize),
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
  },
  {
    key: "fetchConcurrency",
    label: "Thumbnails fetched at once",
    type: "number",
    min: "1",
    max: "64",
    default: String(DEFAULTS.fetchConcurrency),
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
  },
  {
    key: "modelHost",
    label: "Ranking model download host",
    type: "url",
    default: DEFAULTS.modelHost,
    advanced: true,
    fieldset: RANKING,
    visibleWhen: RANK_ON,
    description:
      "This server downloads the ranking model from here once. Any host with the Hugging Face layout works, a mirror too.",
  },
  {
    key: "runtimeHost",
    label: "Runtime download host",
    type: "url",
    default: DEFAULTS.runtimeHost,
    advanced: true,
    fieldset: RUNTIME,
    visibleWhen: RANK_ON,
    description:
      "An npm CDN that serves package@version/path, such as cdn.jsdelivr.net/npm or unpkg.com.",
  },
  {
    key: "transformersVersion",
    label: "transformers.js version",
    type: "text",
    default: DEFAULTS.transformersVersion,
    advanced: true,
    fieldset: RUNTIME,
    visibleWhen: RANK_ON,
  },
  {
    key: "ortVersion",
    label: "onnxruntime-web version",
    type: "text",
    default: DEFAULTS.ortVersion,
    placeholder: "Same as transformers.js",
    advanced: true,
    fieldset: RUNTIME,
    visibleWhen: RANK_ON,
    description: "Leave blank to use the version transformers.js depends on.",
  },
  {
    key: "checksums",
    label: "Runtime checksums",
    type: "textarea",
    default: DEFAULTS.checksums,
    advanced: true,
    fieldset: RUNTIME,
    visibleWhen: RANK_ON,
    description:
      "One file name and SHA-256 per line. The server refuses a download that doesn't match. The defaults match the default versions, so update or clear them when you change a version. The server doesn't check files missing from the list.",
  },
];

export const text = (value: unknown, fallback: string) =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;

const _num = (value: unknown, fallback: number, min: number, max: number) => {
  const n = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const _bool = (value: unknown, fallback: boolean) =>
  value === true || value === "true"
    ? true
    : value === false || value === "false"
      ? false
      : fallback;

const _pick = (value: unknown, allowed: string[], fallback: string) =>
  allowed.includes(value as string) ? (value as string) : fallback;

export const host = (value: unknown, fallback: string) =>
  text(value, fallback).replace(/\/+$/, "");

const _matching = (value: unknown, pattern: RegExp, fallback: string) =>
  pattern.test(text(value, "")) ? text(value, "") : fallback;

export const wanted = (settings: Record<string, unknown> = {}) => {
  const number = (key: keyof typeof DEFAULTS, min: number, max: number) =>
    _num(settings[key], DEFAULTS[key] as number, min, max);
  const whole = (key: keyof typeof DEFAULTS, min: number, max: number) =>
    Math.round(number(key, min, max));
  return {
    baseUrl: text(settings.baseUrl, DEFAULTS.baseUrl),
    provider: _pick(settings.provider, PROVIDER_OPTIONS, AUTO),
    model: text(settings.model, DEFAULTS.model),
    apiKey: text(settings.apiKey, ""),
    timeoutSeconds: number("timeoutSeconds", 5, 600),
    prompt: text(settings.prompt, DEFAULTS.prompt),
    refinePrompt: text(settings.refinePrompt, DEFAULTS.refinePrompt),
    maxImageMb: number("maxImageMb", 1, 50),
    maxConcurrent: whole("maxConcurrent", 1, 32),
    describe: _bool(settings.describe, DEFAULTS.describe),
    rank: _bool(settings.rank, DEFAULTS.rank),
    rankModel: _matching(settings.rankModel, REPO_RE, DEFAULTS.rankModel),
    rankRevision:
      typeof settings.rankRevision === "string"
        ? settings.rankRevision.trim()
        : DEFAULTS.rankRevision,
    device: _pick(settings.device, DEVICES, DEFAULTS.device),
    gpuDtype: _pick(settings.gpuDtype, DTYPES, DEFAULTS.gpuDtype),
    wasmDtype: _pick(settings.wasmDtype, DTYPES, DEFAULTS.wasmDtype),
    weakMatches: _pick(settings.weakMatches, WEAK_MODES, DEFAULTS.weakMatches),
    matchThreshold: number("matchThreshold", 0, 100),
    sameThreshold: number("sameThreshold", 0, 100),
    textWeight: number("textWeight", 0, 10),
    batchSize: whole("batchSize", 1, 64),
    fetchConcurrency: whole("fetchConcurrency", 1, 64),
    modelHost: host(settings.modelHost, DEFAULTS.modelHost),
    runtimeHost: host(settings.runtimeHost, DEFAULTS.runtimeHost),
    transformersVersion: _matching(
      settings.transformersVersion,
      VERSION_RE,
      DEFAULTS.transformersVersion,
    ),
    ortVersion: _matching(settings.ortVersion, VERSION_RE, ""),
    checksums:
      typeof settings.checksums === "string"
        ? settings.checksums
        : DEFAULTS.checksums,
  };
};

export type Settings = ReturnType<typeof wanted>;
