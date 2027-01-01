import { resolveProviderBaseUrl } from "./base-url.ts";
import { withExtras } from "./headers.ts";
import { reason, troubleIn } from "../../providers/send.ts";
import { readNdjson } from "./ndjson.ts";
import { parseToolArgs } from "./tool-args.ts";
import {
  ChatRole,
  ChunkKind,
  OLLAMA_DEFAULT_BASE,
  ProviderId,
  ToolChoice,
} from "./types.ts";

const LOG_NS = "ai-summary:ollama";

const _toOllamaMessage = (m) => {
  if (m.toolCalls?.length) {
    return {
      role: ChatRole.Assistant,
      content: m.content || "",
      tool_calls: m.toolCalls.map((c) => ({ function: { name: c.name, arguments: parseToolArgs(c.arguments) ?? {} } })),
    };
  }
  if (m.role === ChatRole.Tool) return { role: ChatRole.Tool, content: m.content, tool_name: m.name };
  return m;
};

const _toolFields = (opts) =>
  opts.tools?.length && opts.toolChoice !== ToolChoice.None
    ? { tools: opts.tools.map((tool) => ({ type: "function", function: tool })) }
    : {};

const _neutralCall = (call, i) => ({
  id: call.id || `call_${i}`,
  name: call.function.name,
  arguments: JSON.stringify(call.function.arguments ?? {}),
});

const resolveOllamaBase = (baseUrl) => {
  const base = resolveProviderBaseUrl(baseUrl ?? "", OLLAMA_DEFAULT_BASE);
  try {
    const url = new URL(base);
    if (url.pathname === "/v1") return url.origin;
  } catch {}
  return base.replace(/\/$/, "");
};

const callOllama = (config, messages, opts) => {
  const headers = { "Content-Type": "application/json" };
  if (config.apiKey) headers["Authorization"] = `Bearer ${config.apiKey}`;
  return fetch(`${resolveOllamaBase(config.baseUrl)}/api/chat`, {
    method: "POST",
    headers: withExtras(headers, config),
    body: JSON.stringify({
      model: config.model,
      messages: messages.map(_toOllamaMessage),
      stream: true,
      ..._toolFields(opts),
      ...(opts.enableThinking || opts.disableThinking ? { think: !!opts.enableThinking } : {}),
      options: { num_predict: opts.maxTokens },
    }),
    signal: opts.signal,
  });
};

export const streamOllama = async function* (config, messages, opts) {
  let res;
  try {
    res = await callOllama(config, messages, opts);
  } catch (err) {
    console.warn(LOG_NS, "request failed", reason(err));
    yield { kind: ChunkKind.Error, message: "AI request failed" };
    return;
  }
  if (!res.ok || !res.body) {
    console.warn(LOG_NS, "bad response", await troubleIn(res, config.model));
    yield { kind: ChunkKind.Error, message: `Provider returned ${res.status}` };
    return;
  }
  let finishReason;
  const calls = [];
  for await (const line of readNdjson(res.body)) {
    let payload;
    try {
      payload = JSON.parse(line);
    } catch {
      continue;
    }
    const thinking = payload.message?.thinking;
    if (thinking) yield { kind: ChunkKind.Thinking, text: thinking };
    const text = payload.message?.content;
    if (text) yield { kind: ChunkKind.Text, text };
    for (const call of payload.message?.tool_calls ?? []) {
      if (call?.function?.name) calls.push(_neutralCall(call, calls.length));
    }
    if (payload.done) {
      finishReason = payload.done_reason;
      break;
    }
  }
  if (calls.length) yield { kind: ChunkKind.ToolCalls, calls };
  yield { kind: ChunkKind.Done, finishReason };
};

export const ollamaAdapter = {
  id: ProviderId.Ollama,
  stream: streamOllama,
  supportsTools: true,
  settings: {
    label: "Ollama",
    requires: { baseUrl: false, apiKey: false },
    notes:
      "A blank base URL uses `http://localhost:11434`. Only set a key if a proxy in front of Ollama asks for one.",
    fields: [],
  },
};
