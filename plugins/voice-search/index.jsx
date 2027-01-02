import { Button, extension } from "degoog";
import { BRAND_COLORS, DEVICES, DTYPES, FIELDS } from "./fields.ts";
import {
  ORT_FILES,
  RUNTIME_FILES,
  findModels,
  prepareSpeech,
  serveModel,
  serveRuntime,
  speech,
} from "./speech.ts";

const USUAL_WORD = "search";
const MAX_WORD_LENGTH = 40;
const MAX_COLORS = 6;
const LANGUAGE = /^[a-z]{2,3}$/;
const COLOR =
  /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla|oklch|var)\([\w\s,.%#/-]+\))$/i;
const BETWEEN_COLORS = /[\n;]|,(?![^(]*\))/;

let _core;

const _triggerWord = ({ triggerWord }) =>
  triggerWord
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_WORD_LENGTH) || USUAL_WORD;

const _language = ({ language }) => {
  const code = language.trim().toLowerCase();
  return LANGUAGE.test(code) ? code : "";
};

const _colors = ({ waveColors }) => {
  const colors = waveColors.split(BETWEEN_COLORS).map((color) => color.trim());
  const usable = colors
    .filter((color) => COLOR.test(color))
    .slice(0, MAX_COLORS);
  return usable.length ? usable : BRAND_COLORS;
};

const _config = async (_request, { settings }) => {
  const { repo, revision, device, gpuDtype, wasmDtype } = await speech();
  const {
    silenceSeconds,
    searchOnSilence,
    livePreview,
    previewMs,
    pauseMs,
    maxPhraseSeconds,
    vadThreshold,
  } = settings;
  const config = {
    triggerWord: _triggerWord(settings),
    language: _language(settings),
    silenceSeconds,
    searchOnSilence,
    livePreview,
    previewMs: Math.round(previewMs),
    pauseMs: Math.round(pauseMs),
    maxPhraseSeconds,
    vadThreshold,
    model: repo,
    revision,
    device,
    gpuDtype,
    wasmDtype,
    colors: _colors(settings),
  };
  return Response.json(config, { headers: { "Cache-Control": "no-store" } });
};

const _askForModels = async ({ modelHost }, fetch, signal) => {
  try {
    return await findModels(modelHost, fetch, signal);
  } catch (err) {
    console.warn(
      `[voice-search] the list of models could not be read: ${err.code ?? err.message}`,
    );
    return [];
  }
};

const DTYPE = { type: "string", enum: DTYPES };
const DTYPE_PER_PART = {
  type: "object",
  properties: { encoder_model: DTYPE, decoder_model_merged: DTYPE },
};

const _fileQuery = (f) => ({
  type: "object",
  properties: { f: { type: "string", ...f } },
  required: ["f"],
});

export default extension({
  name: "Voice search",
  description:
    "Search by speaking. Press the microphone, say your search and end with the trigger word. Whisper runs in the browser, so the audio stays on the device.",
  isClientExposed: false,
  settingsSchema: FIELDS,
  init: (ctx) => {
    _core = ctx;
  },
  configure: (settings) => {
    if (_core) prepareSpeech(settings, _core.fetch);
  },
  getFieldOptions: async (key, values, signal, { fetch, t }) => {
    if (key !== "model") return { options: [] };
    const options = await _askForModels(values, fetch, signal);
    return {
      options,
      notice: options.length
        ? t("notices.foundModels", { count: options.length })
        : t("notices.noModels"),
    };
  },
  searchButtons: [{ id: "mic", icon: "mic.svg" }],
  command: {
    trigger: "voice",
    aliases: ["voicesearch"],
    supportsNojs: false,
    execute: (_args, { t, settings }) => (
      <>
        <p>
          <Button class="voice-search-start">{t("command.start")}</Button>
        </p>
        <p class="hint">
          {t("command.hint")} <strong>"{_triggerWord(settings)}"</strong>.
        </p>
      </>
    ),
  },
  routes: [
    {
      method: "get",
      path: "/config",
      rateLimit: false,
      handler: _config,
      doc: {
        summary: "api.config.summary",
        description: "api.config.description",
        response: "json",
        responseSchema: {
          type: "object",
          properties: {
            triggerWord: { type: "string" },
            language: { type: "string" },
            silenceSeconds: { type: "number" },
            searchOnSilence: { type: "boolean" },
            livePreview: { type: "boolean" },
            previewMs: { type: "integer" },
            pauseMs: { type: "integer" },
            maxPhraseSeconds: { type: "number" },
            vadThreshold: { type: "number" },
            model: { type: "string" },
            revision: { type: "string" },
            device: { type: "string", enum: DEVICES },
            gpuDtype: DTYPE_PER_PART,
            wasmDtype: DTYPE_PER_PART,
            colors: { type: "array", items: { type: "string" } },
          },
        },
      },
    },
    {
      method: "get",
      path: "/runtime",
      rateLimit: false,
      handler: (_request, ctx) => serveRuntime(ctx.query.f, ctx),
      doc: {
        summary: "api.runtime.summary",
        description: "api.runtime.description",
        query: _fileQuery({
          enum: RUNTIME_FILES,
          description: "api.runtime.f",
        }),
        response: "binary",
      },
    },
    {
      method: "get",
      path: "/model",
      rateLimit: false,
      handler: (_request, ctx) => serveModel(ctx.query.f, ctx),
      doc: {
        summary: "api.model.summary",
        description: "api.model.description",
        query: _fileQuery({
          example: "config.json",
          description: "api.model.f",
        }),
        response: "binary",
      },
    },
    ...ORT_FILES.map((name) => ({
      method: "get",
      path: `/ort/${name}`,
      rateLimit: false,
      handler: (_request, ctx) => serveRuntime(name, ctx),
      doc: {
        summary: "api.ort.summary",
        description: "api.ort.description",
        response: name.endsWith(".wasm") ? "binary" : "javascript",
      },
    })),
  ],
});
