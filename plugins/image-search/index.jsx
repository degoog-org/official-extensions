import { extension } from "degoog";
import { DEVICES, DTYPES, FIELDS, wanted, WEAK_MODES } from "./fields.ts";
import Pick from "./pick.client.jsx";
import {
  modelFile,
  ORT_FILES,
  prepareRanking,
  rankingConfig,
  RUNTIME_NAMES,
  runtimeFile,
} from "./ranking.ts";
import {
  connect,
  describes,
  fieldOptions,
  imageQuery,
  prepareVision,
} from "./vision.ts";

let _core;

const _route = (path, handler, doc) => ({
  method: "get",
  path,
  rateLimit: false,
  handler,
  doc,
});

export default extension({
  name: "Image search",
  description:
    "Better image search. Your vision model turns the picture into a search query for your normal image engines, and the visitor's browser reorders the results by how close they look to the picture. Each part can be turned off on its own.",
  isClientExposed: false,
  settingsSchema: FIELDS,
  init: (ctx) => {
    _core = ctx;
    connect(ctx);
  },
  configure: (settings) => {
    const chosen = wanted(settings);
    prepareVision(chosen);
    prepareRanking(chosen, _core.fetch);
  },
  getFieldOptions: fieldOptions,
  command: {
    trigger: "lens",
    aliases: ["imagesearch"],
    supportsNojs: false,
    describesImages: describes,
    imageQuery,
    execute: (_args, { t }) => (
      <div class="image-search-command">
        <Pick />
        <p>{t("command.hint")}</p>
      </div>
    ),
  },
  routes: [
    _route("/config", rankingConfig, {
      summary: "api.config.summary",
      description: "api.config.description",
      response: "json",
      responseSchema: {
        type: "object",
        properties: {
          model: { type: "string" },
          revision: { type: "string" },
          device: { type: "string", enum: DEVICES },
          gpuDtype: { type: "string", enum: DTYPES },
          wasmDtype: { type: "string", enum: DTYPES },
          weakMatches: { type: "string", enum: WEAK_MODES },
          matchThreshold: { type: "number", minimum: 0, maximum: 1 },
          sameThreshold: { type: "number", minimum: 0, maximum: 1 },
          textWeight: { type: "number" },
          batchSize: { type: "integer" },
          fetchConcurrency: { type: "integer" },
          rank: { type: "boolean" },
        },
      },
    }),
    _route(
      "/runtime",
      (request, { query }) => runtimeFile(request, query.f ?? ""),
      {
        summary: "api.runtime.summary",
        description: "api.runtime.description",
        query: {
          type: "object",
          properties: {
            f: {
              type: "string",
              enum: RUNTIME_NAMES,
              description: "api.runtime.f",
            },
          },
          required: ["f"],
        },
        response: "binary",
      },
    ),
    _route("/model", (request, { query }) => modelFile(request, query), {
      summary: "api.model.summary",
      description: "api.model.description",
      query: {
        type: "object",
        properties: {
          f: {
            type: "string",
            example: "config.json",
            description: "api.model.f",
          },
          m: { type: "string", description: "api.model.m" },
          r: { type: "string", description: "api.model.r" },
        },
        required: ["f"],
      },
      response: "binary",
    }),
    ...ORT_FILES.map((name) =>
      _route(`/ort/${name}`, (request) => runtimeFile(request, name), {
        summary: "api.ort.summary",
        description: "api.ort.description",
        response: name.endsWith(".wasm") ? "binary" : "javascript",
      }),
    ),
  ],
});
