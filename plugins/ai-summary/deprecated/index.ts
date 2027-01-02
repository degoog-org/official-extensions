import {
  adapterRequirements,
  ChatRole,
  DetectSource,
  effectiveProviderId,
  forgetDetection,
  listModels,
  PROVIDER_LABELS,
  PROVIDER_ORDER,
  sniffProvider,
} from "./providers/index.ts";
import {
  DEFAULT_SYSTEM_PROMPT,
  SEARCH_NUDGE,
  withToolGuidance,
} from "./src/prompt.ts";
import {
  parseSettings,
  settingsSchema,
  FOLLOWUP_MIN_TOKENS,
} from "./src/settings.ts";
import {
  buildSources,
  buildUserPrompt,
  buildPanelHtml,
  summaryCacheKey,
} from "./src/panel.ts";
import { runStream } from "./src/pipeline.ts";
import { cleanChatMessages } from "./src/messages.ts";
import { asksToSearch } from "./src/intent.ts";
import { forgetMcp } from "./src/mcp.ts";

const AI_SUMMARY_ID = "ai-summary-slot";
const MODEL_FIELD_KEY = "model";
const PROVIDER_FIELD_KEY = "provider";
const SUMMARY_NAMESPACE = "ext:ai-summary:summary";
const SHORT_TTL_MS = 2 * 60 * 1000;
const ROUTE_STREAM = "/stream";
const ROUTE_CHAT = "/chat";
const ROUTE_ANIMATIONS = "/animations.js";
const MAX_CHAT_SOURCES = 60;

let _settings = parseSettings({});
let _summaryCache = null;
let _animationsSource = "";

const resolveCache = (ctx) => {
  if (typeof ctx?.useCache === "function") {
    return ctx.useCache(SUMMARY_NAMESPACE, SHORT_TTL_MS);
  }
  if (typeof ctx?.createCache === "function") {
    const sync = ctx.createCache(SHORT_TTL_MS);
    return {
      get: async (k) => sync.get(k),
      set: async (k, v) => sync.set(k, v),
      delete: async (k) => { if (typeof sync.delete === "function") sync.delete(k); },
      clear: async () => sync.clear(),
    };
  }
  return null;
};

const summaryMessages = (query, results) => [
  { role: ChatRole.System, content: _settings.systemPrompt || DEFAULT_SYSTEM_PROMPT },
  { role: ChatRole.User, content: buildUserPrompt(query, buildSources(results)) },
];

const withChatTools = (messages) => {
  const lastAsk = messages.findLast((m) => m.role === ChatRole.User)?.content;
  return withToolGuidance(messages, asksToSearch(lastAsk) ? SEARCH_NUDGE : "");
};

const providerOptions = () =>
  PROVIDER_ORDER.map((id) => ({ value: id, label: PROVIDER_LABELS[id] ?? id }));

const detectProvider = async (settings) => {
  forgetDetection(settings.baseUrl);
  const found = await sniffProvider(settings.baseUrl, settings.apiKey);
  const options = providerOptions();
  if (found.source === DetectSource.Fallback) {
    return {
      options,
      notice: `Could not identify ${found.origin}. Pick a provider yourself; OpenAI compatible is the safe bet.`,
    };
  }
  const where = settings.baseUrl.trim()
    ? `at ${found.origin}`
    : `on the default ${found.origin}, since no base URL is set`;
  return {
    options,
    value: found.id,
    notice: `Detected ${PROVIDER_LABELS[found.id]} ${where}.`,
  };
};

const fetchModels = async (settings) => {
  const id = effectiveProviderId(settings.provider, settings.openAICompatProvider);
  const options = await listModels(id, settings);
  const label = PROVIDER_LABELS[id] ?? id;
  return {
    options,
    notice: options.length
      ? `${options.length} models served over the ${label} API.`
      : `No models came back from the ${label} API. Check the base URL and key, or type the model id yourself.`,
  };
};

const isQuestion = (query) => query.trim().endsWith("?");

const canSummarize = (query) =>
  !_settings.questionMarkOnly || _settings.askFirst || isQuestion(query);

const waitsForClick = (query) =>
  _settings.askFirst && !(_settings.questionMarkOnly && isQuestion(query));

const LANGUAGE_RE = /^[a-z]{2}$/;

const pickLanguage = (raw) => {
  const code = String(raw ?? "").trim().toLowerCase();
  return LANGUAGE_RE.test(code) ? code : "";
};

const jsonError = (msg, status) =>
  new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const slot = {
  id: AI_SUMMARY_ID,
  settingsId: AI_SUMMARY_ID,
  name: "AI Summary",
  waitForResults: true,
  get description() {
    return this.t?.("ai-summary-slot.description") ?? "AI Summary";
  },
  position: "at-a-glance",
  isClientExposed: false,

  async init(ctx) {
    _summaryCache = resolveCache(ctx);
    _animationsSource = (await ctx.readFile?.("robot.client.js")) ?? "";
  },

  configure(s) {
    _settings = parseSettings(s ?? {});
    forgetDetection(_settings.baseUrl);
    forgetMcp();
  },

  async getFieldOptions(key, values) {
    const settings = parseSettings(values ?? {});
    if (key === PROVIDER_FIELD_KEY) return detectProvider(settings);
    if (key === MODEL_FIELD_KEY) return fetchModels(settings);
    return { options: [] };
  },

  async trigger(query) {
    if (!_settings.model) return false;
    const reqs = adapterRequirements(_settings.provider, _settings.openAICompatProvider);
    if (reqs.baseUrl && !_settings.baseUrl) return false;
    if (reqs.apiKey && !_settings.apiKey) return false;
    return canSummarize(query);
  },

  async execute(query, context) {
    const results = context?.results ?? [];
    if (results.length === 0) return { html: "" };
    if (!_settings.model) return { html: "" };
    if (!canSummarize(query)) return { html: "" };
    const sources = buildSources(results, context?.signFaviconUrl);
    return {
      html: buildPanelHtml(
        this.t,
        query.trim(),
        sources,
        _settings.hideOnError,
        _settings.enableInputStyling,
        _settings.openLinksInNewTab,
        waitsForClick(query),
      ),
    };
  },

  settingsSchema,
};

const LANGUAGE_DOC = {
  type: "string",
  example: "en",
  description: "ai-summary-slot.api.language",
};

export const routes = [
  {
    method: "get",
    path: ROUTE_ANIMATIONS,
    doc: {
      summary: "ai-summary-slot.api.animations.summary",
      response: "javascript",
    },
    handler: () =>
      _animationsSource
        ? new Response(_animationsSource, {
            headers: { "Content-Type": "text/javascript", "Cache-Control": "no-cache" },
          })
        : jsonError("Not ready", 503),
  },
  {
    method: "post",
    path: ROUTE_STREAM,
    doc: {
      summary: "ai-summary-slot.api.stream.summary",
      description: "ai-summary-slot.api.stream.description",
      body: {
        type: "object",
        properties: {
          query: { type: "string", description: "ai-summary-slot.api.stream.query" },
          results: {
            type: "array",
            description: "ai-summary-slot.api.stream.results",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                url: { type: "string", format: "uri" },
                snippet: { type: "string" },
              },
            },
          },
          language: LANGUAGE_DOC,
        },
        required: ["query", "results"],
      },
      bodyType: "json",
      response: "sse",
    },
    async handler(req) {
      let body;
      try {
        body = await req.json();
      } catch {
        return jsonError("Invalid JSON", 400);
      }
      const query = (body.query ?? "").trim();
      const results = Array.isArray(body.results) ? body.results : [];
      if (!query || results.length === 0) return jsonError("Missing query or results", 400);
      if (!_settings.model) return jsonError("AI summary not configured", 400);
      if (!canSummarize(query)) return jsonError("Question-only mode", 403);
      const language = pickLanguage(body.language);
      return runStream({
        messages: summaryMessages(query, results),
        maxTokens: _settings.maxTokens,
        cacheKey: `${summaryCacheKey(query, results)}${language ? `|${language}` : ""}`,
        settings: _settings,
        cache: _summaryCache,
        sessionSeed: query,
        language,
      });
    },
  },
  {
    method: "post",
    path: ROUTE_CHAT,
    doc: {
      summary: "ai-summary-slot.api.chat.summary",
      description: "ai-summary-slot.api.chat.description",
      body: {
        type: "object",
        properties: {
          messages: {
            type: "array",
            description: "ai-summary-slot.api.chat.messages",
            items: {
              type: "object",
              properties: {
                role: { type: "string", enum: [ChatRole.System, ChatRole.User, ChatRole.Assistant] },
                content: { type: "string" },
              },
              required: ["role", "content"],
            },
          },
          language: LANGUAGE_DOC,
          sources: {
            type: "array",
            description: "ai-summary-slot.api.chat.sources",
            items: {
              type: "object",
              properties: {
                i: { type: "integer", minimum: 1 },
                u: { type: "string", format: "uri" },
              },
            },
          },
        },
        required: ["messages"],
      },
      bodyType: "json",
      response: "sse",
    },
    async handler(req) {
      let body;
      try {
        body = await req.json();
      } catch {
        return jsonError("Invalid JSON", 400);
      }
      const messages = Array.isArray(body.messages) ? cleanChatMessages(body.messages) : [];
      if (!messages.some((m) => m.role === ChatRole.User)) {
        return jsonError("Missing messages", 400);
      }
      if (!_settings.model) return jsonError("AI summary not configured", 400);
      return runStream({
        messages,
        withTools: withChatTools,
        maxTokens: Math.max(_settings.maxTokens, FOLLOWUP_MIN_TOKENS),
        settings: _settings,
        cache: _summaryCache,
        sessionSeed: String(messages[0]?.content ?? ""),
        language: pickLanguage(body.language),
        sources: Array.isArray(body.sources) ? body.sources.slice(-MAX_CHAT_SOURCES) : [],
      });
    },
  },
];
