import { resolveProviderBaseUrl } from "./base-url.ts";
import { reasoningEffortField } from "./fields.ts";
import { geminiKey, withExtras } from "./headers.ts";
import { send, tellFailure, troubleIn } from "./send.ts";
import { readSse } from "./sse.ts";
import { parseToolArgs } from "./tool-args.ts";
import {
  ChatRole,
  ChunkKind,
  GEMINI_DEFAULT_BASE,
  ProviderId,
  ReasoningEffort,
  ToolChoice,
} from "./types.ts";

const LOG_NS = "ai-summary:gemini";
const LEGACY_MODEL = /^(models\/)?gemini-(1|2)(\.|-)/;
const BAD_REQUEST = 400;
const LOCAL_CALL_ID = "gemini-call-";
const CALLING_MODE = Object.freeze({ [ToolChoice.Auto]: "AUTO", [ToolChoice.None]: "NONE" });
const SCHEMA_KEYS = new Set([
  "type",
  "title",
  "description",
  "nullable",
  "enum",
  "items",
  "properties",
  "required",
  "anyOf",
  "minItems",
  "maxItems",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "pattern",
]);

const _schemaType = (type) => {
  const types = Array.isArray(type) ? type : [type];
  const real = types.filter((t) => typeof t === "string" && t !== "null");
  return { type: real[0]?.toUpperCase(), nullable: real.length < types.length };
};

const _geminiSchema = (schema) => {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return schema;
  const out = {};
  for (const [key, value] of Object.entries(schema)) {
    if (!SCHEMA_KEYS.has(key)) continue;
    if (key === "properties") {
      out.properties = Object.fromEntries(Object.entries(value ?? {}).map(([name, sub]) => [name, _geminiSchema(sub)]));
    } else if (key === "items") out.items = _geminiSchema(value);
    else if (key === "anyOf") out.anyOf = Array.isArray(value) ? value.map(_geminiSchema) : value;
    else if (key === "type") {
      const { type, nullable } = _schemaType(value);
      if (type) out.type = type;
      if (nullable) out.nullable = true;
    } else out[key] = value;
  }
  return out;
};

const _modelParts = (m) => [
  ...(m.content ? [{ text: m.content }] : []),
  ...m.toolCalls.map((c) => ({
    functionCall: {
      name: c.name,
      args: parseToolArgs(c.arguments) ?? {},
      ...(c.id.startsWith(LOCAL_CALL_ID) ? {} : { id: c.id }),
    },
  })),
];

const _responsePart = (m) => ({
  functionResponse: {
    name: m.name,
    response: { result: m.content },
    ...(String(m.toolCallId ?? "").startsWith(LOCAL_CALL_ID) ? {} : { id: m.toolCallId }),
  },
});

const toGeminiContents = (messages, systemAsUser = false) => {
  const contents = [];
  let system = "";
  for (const m of messages) {
    if (m.role === ChatRole.System) {
      system += (system ? "\n\n" : "") + m.content;
      continue;
    }
    if (m.role === ChatRole.Tool) {
      const last = contents.at(-1);
      if (last?.role === "user" && last.parts.every((p) => p.functionResponse)) last.parts.push(_responsePart(m));
      else contents.push({ role: "user", parts: [_responsePart(m)] });
      continue;
    }
    if (m.toolCalls?.length) {
      contents.push({ role: "model", parts: m.replay ?? _modelParts(m) });
      continue;
    }
    contents.push({
      role: m.role === ChatRole.Assistant ? "model" : "user",
      parts: [{ text: m.content }],
    });
  }
  if (systemAsUser && system) {
    const first = contents[0];
    if (first?.role === "user") first.parts.unshift({ text: system });
    else contents.unshift({ role: "user", parts: [{ text: system }] });
    system = "";
  }
  return { contents, system };
};

export const thinkingVariants = (model, opts) => {
  const legacy = LEGACY_MODEL.test(model ?? "");
  if (opts.enableThinking) {
    const level = opts.reasoningEffort ?? ReasoningEffort.Medium;
    const leveled = { includeThoughts: true, thinkingLevel: level };
    return legacy
      ? [{ includeThoughts: true }, leveled]
      : [leveled, { includeThoughts: true }];
  }
  if (!opts.disableThinking) return [];
  const off = [{ thinkingLevel: "minimal" }, { thinkingLevel: "low" }];
  return legacy ? [{ thinkingBudget: 0 }, ...off] : [...off, { thinkingBudget: 0 }];
};

export const requestVariants = (model, opts) => [
  ...thinkingVariants(model, opts).map((thinkingConfig) => ({ thinkingConfig, systemAsUser: false })),
  { thinkingConfig: null, systemAsUser: false },
  { thinkingConfig: null, systemAsUser: true },
];

export const buildGeminiBody = (messages, opts, variant) => {
  const { contents, system } = toGeminiContents(messages, variant.systemAsUser);
  const generationConfig = { maxOutputTokens: opts.maxTokens };
  if (variant.thinkingConfig) generationConfig.thinkingConfig = variant.thinkingConfig;
  const body = { contents, generationConfig };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (opts.tools?.length) {
    body.tools = [{
      functionDeclarations: opts.tools.map((t) => ({
        name: t.name,
        description: t.description,
        parameters: _geminiSchema(t.parameters),
      })),
    }];
    body.toolConfig = { functionCallingConfig: { mode: CALLING_MODE[opts.toolChoice] ?? CALLING_MODE[ToolChoice.Auto] } };
  }
  return body;
};

const callGemini = (config, messages, opts, variant) => {
  const base = resolveProviderBaseUrl(config.baseUrl ?? "", GEMINI_DEFAULT_BASE);
  const url = `${base}/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse`;
  return send(url, {
    method: "POST",
    headers: withExtras(
      {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...geminiKey(config.apiKey),
      },
      config,
    ),
    body: JSON.stringify(buildGeminiBody(messages, opts, variant)),
    signal: opts.signal,
  });
};

const workingVariant = new Map();

const variantKey = (config, opts) =>
  `${config.baseUrl ?? ""}|${config.model}|${!!opts.enableThinking}|${!!opts.disableThinking}|${opts.reasoningEffort ?? ""}`;

const describe = (variant) =>
  JSON.stringify({ thinkingConfig: variant.thinkingConfig, systemAsUser: variant.systemAsUser });

const requestWithFallback = async (config, messages, opts) => {
  const variants = requestVariants(config.model, opts);
  const key = variantKey(config, opts);
  const start = workingVariant.get(key) ?? 0;
  let res;
  for (let i = start; i < variants.length; i++) {
    res = await callGemini(config, messages, opts, variants[i]);
    if (res.status !== BAD_REQUEST || i === variants.length - 1) {
      if (res.ok) workingVariant.set(key, i);
      return res;
    }
    const trouble = await troubleIn(res);
    console.warn(
      LOG_NS,
      `${trouble} with ${describe(variants[i])}, trying the next request shape`,
    );
  }
  return res;
};

export const streamGemini = async function* (config, messages, opts) {
  let res;
  try {
    res = await requestWithFallback(config, messages, opts);
  } catch (err) {
    tellFailure(LOG_NS, err, opts.signal);
    yield { kind: ChunkKind.Error, message: "AI request failed" };
    return;
  }
  if (!res.ok || !res.body) {
    console.warn(LOG_NS, "bad response", await troubleIn(res));
    yield { kind: ChunkKind.Error, message: `Provider returned ${res.status}` };
    return;
  }
  let finishReason;
  let spoken = "";
  const callParts = [];
  for await (const ev of readSse(res.body)) {
    let payload;
    try {
      payload = JSON.parse(ev.data);
    } catch {
      continue;
    }
    const cand = payload.candidates?.[0];
    if (!cand) continue;
    for (const part of cand.content?.parts ?? []) {
      if (part.functionCall?.name) {
        callParts.push(part);
        continue;
      }
      if (!part.text) continue;
      if (part.thought) {
        yield { kind: ChunkKind.Thinking, text: part.text };
      } else {
        spoken += part.text;
        yield { kind: ChunkKind.Text, text: part.text };
      }
    }
    if (cand.finishReason) finishReason = cand.finishReason;
  }
  if (callParts.length) {
    yield {
      kind: ChunkKind.ToolCalls,
      calls: callParts.map(({ functionCall: fc }, i) => ({
        id: fc.id || `${LOCAL_CALL_ID}${i}`,
        name: fc.name,
        arguments: JSON.stringify(fc.args ?? {}),
      })),
      replay: [...(spoken ? [{ text: spoken }] : []), ...callParts],
    };
  }
  yield { kind: ChunkKind.Done, finishReason };
};

export const geminiAdapter = {
  id: ProviderId.Gemini,
  stream: streamGemini,
  supportsTools: true,
  settings: {
    label: "Google Gemini",
    requires: { baseUrl: false, apiKey: true },
    notes:
      "Needs a key from [Google AI Studio](https://aistudio.google.com/apikey). A blank base URL uses `https://generativelanguage.googleapis.com/v1beta`. Gemini 3 models can't turn thinking off, so with thinking off they run at the lowest level the model takes.",
    fields: [reasoningEffortField],
  },
};
