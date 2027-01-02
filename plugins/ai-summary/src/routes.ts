import { ChatRole } from "../providers/index.ts";
import { asksToSearch } from "./intent.ts";
import { cleanChatMessages } from "./messages.ts";
import { runStream } from "./pipeline.ts";
import {
  DEFAULT_SYSTEM_PROMPT,
  SEARCH_NUDGE,
  withToolGuidance,
} from "./prompt.ts";
import { buildSources, buildUserPrompt, summaryCacheKey } from "./results.ts";
import { currentSettings, FOLLOWUP_MIN_TOKENS } from "./settings.ts";
import { canSummarize } from "./when.ts";

const SUMMARY_CACHE = "summary";
const SUMMARY_TTL_MS = 2 * 60 * 1000;
const MAX_CHAT_SOURCES = 60;
const LANGUAGE = /^[a-z]{2}$/;

const _refuse = (error, status) => Response.json({ error }, { status });

const _bodyOf = (request) => request.json().catch(() => null);

const _languageOf = ({ language }) => {
  const code = String(language ?? "")
    .trim()
    .toLowerCase();
  return LANGUAGE.test(code) ? code : "";
};

const _withTools = (messages) => {
  const lastAsk = messages.findLast(
    ({ role }) => role === ChatRole.User,
  )?.content;
  return withToolGuidance(messages, asksToSearch(lastAsk) ? SEARCH_NUDGE : "");
};

const _summarize = async (request, { useCache }) => {
  const body = await _bodyOf(request);
  if (!body) return _refuse("Invalid JSON", 400);
  const settings = currentSettings();
  const query = String(body.query ?? "").trim();
  const results = Array.isArray(body.results) ? body.results : [];
  if (!query || !results.length)
    return _refuse("Missing query or results", 400);
  if (!settings.model) return _refuse("AI summary not configured", 400);
  if (!canSummarize(query)) return _refuse("Question-only mode", 403);
  const language = _languageOf(body);
  return runStream({
    messages: [
      {
        role: ChatRole.System,
        content: settings.systemPrompt || DEFAULT_SYSTEM_PROMPT,
      },
      {
        role: ChatRole.User,
        content: buildUserPrompt(query, buildSources(results)),
      },
    ],
    maxTokens: settings.maxTokens,
    cacheKey: [summaryCacheKey(query, results), language]
      .filter(Boolean)
      .join("|"),
    settings,
    cache: useCache(SUMMARY_CACHE, SUMMARY_TTL_MS),
    sessionSeed: query,
    language,
  });
};

const _chat = async (request) => {
  const body = await _bodyOf(request);
  if (!body) return _refuse("Invalid JSON", 400);
  const settings = currentSettings();
  const messages = Array.isArray(body.messages)
    ? cleanChatMessages(body.messages)
    : [];
  if (!messages.some(({ role }) => role === ChatRole.User))
    return _refuse("Missing messages", 400);
  if (!settings.model) return _refuse("AI summary not configured", 400);
  return runStream({
    messages,
    withTools: _withTools,
    maxTokens: Math.max(settings.maxTokens, FOLLOWUP_MIN_TOKENS),
    settings,
    sessionSeed: messages[0].content,
    language: _languageOf(body),
    sources: Array.isArray(body.sources)
      ? body.sources.slice(-MAX_CHAT_SOURCES)
      : [],
  });
};

const LANGUAGE_DOC = {
  type: "string",
  example: "en",
  description: "api.language",
};

const RESULT_DOC = {
  type: "object",
  properties: {
    title: { type: "string" },
    url: { type: "string", format: "uri" },
    snippet: { type: "string" },
  },
};

const MESSAGE_DOC = {
  type: "object",
  properties: {
    role: {
      type: "string",
      enum: [ChatRole.System, ChatRole.User, ChatRole.Assistant],
    },
    content: { type: "string" },
  },
  required: ["role", "content"],
};

const SOURCE_DOC = {
  type: "object",
  properties: {
    i: { type: "integer", minimum: 1 },
    u: { type: "string", format: "uri" },
  },
};

const _post = (path, handler, name, properties, required) => ({
  method: "post",
  path,
  handler,
  doc: {
    summary: `api.${name}.summary`,
    description: `api.${name}.description`,
    body: {
      type: "object",
      properties: { ...properties, language: LANGUAGE_DOC },
      required,
    },
    bodyType: "json",
    response: "sse",
  },
});

export const routes = [
  _post(
    "/stream",
    _summarize,
    "stream",
    {
      query: { type: "string", description: "api.stream.query" },
      results: {
        type: "array",
        description: "api.stream.results",
        items: RESULT_DOC,
      },
    },
    ["query", "results"],
  ),
  _post(
    "/chat",
    _chat,
    "chat",
    {
      messages: {
        type: "array",
        description: "api.chat.messages",
        items: MESSAGE_DOC,
      },
      sources: {
        type: "array",
        description: "api.chat.sources",
        items: SOURCE_DOC,
      },
    },
    ["messages"],
  ),
];
