import { resolveProviderBaseUrl } from "./base-url.js";
import { withExtras } from "./headers.js";
import { readSse } from "./sse.js";
import { ChatRole, ChunkKind, TokenParam, ToolChoice } from "./types.js";

const THINK_OPEN = "<think>";
const THINK_CLOSE = "</think>";
const STOP_MARKERS = ["<|endoftext|>", "<|im_end|>", "<|im_start|>"];

export const pickReason = (d) => {
  if (!d) return undefined;
  if (typeof d.reasoning_content === "string") return d.reasoning_content;
  if (typeof d.reasoning === "string") return d.reasoning;
  if (d.reasoning && typeof d.reasoning === "object") return d.reasoning.content;
  if (typeof d.thinking === "string") return d.thinking;
  return undefined;
};

const firstStop = (s) => {
  let idx = -1;
  for (const m of STOP_MARKERS) {
    const i = s.indexOf(m);
    if (i >= 0 && (idx < 0 || i < idx)) idx = i;
  }
  return idx;
};

const makeSplitter = () => {
  let inThink = false;
  let carry = "";
  return (raw) => {
    let work = carry + raw;
    carry = "";
    let think = "";
    let text = "";
    while (work.length > 0) {
      const tag = inThink ? THINK_CLOSE : THINK_OPEN;
      const hit = work.indexOf(tag);
      if (hit < 0) {
        const partial = work.lastIndexOf("<");
        if (partial >= 0 && tag.startsWith(work.slice(partial))) {
          inThink ? (think += work.slice(0, partial)) : (text += work.slice(0, partial));
          carry = work.slice(partial);
          break;
        }
        inThink ? (think += work) : (text += work);
        break;
      }
      inThink ? (think += work.slice(0, hit)) : (text += work.slice(0, hit));
      work = work.slice(hit + tag.length);
      inThink = !inThink;
    }
    const stopAt = firstStop(text);
    if (stopAt >= 0) return { think, text: text.slice(0, stopAt), stopped: true };
    return { think, text, stopped: false };
  };
};

export const tokenCap = (opts) => ({
  [opts.tokenParam || TokenParam.MaxTokens]: opts.maxTokens,
});

export const GENERIC_THINKING_OFF = Object.freeze({
  reasoning_effort: "none",
  chat_template_kwargs: { enable_thinking: false },
});

const _collectToolCall = (calls, delta) => {
  const slot = Number.isInteger(delta.index) ? delta.index : calls.length;
  const call = (calls[slot] ??= { id: "", name: "", arguments: "" });
  if (delta.id) call.id = delta.id;
  if (delta.function?.name) call.name += delta.function.name;
  if (delta.function?.arguments) call.arguments += delta.function.arguments;
};

const _finishedCalls = (calls) =>
  calls
    .filter((c) => c?.name.trim())
    .map((c, i) => ({ id: c.id || `call_${i}`, name: c.name.trim(), arguments: c.arguments || "{}" }));

const _toOpenAIMessage = (m) => {
  if (m.toolCalls?.length) {
    return {
      role: ChatRole.Assistant,
      content: m.content || null,
      tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.arguments } })),
    };
  }
  if (m.role === ChatRole.Tool) return { role: ChatRole.Tool, tool_call_id: m.toolCallId, content: m.content };
  return m;
};

// ToolChoice.None must not be sent as tool_choice: "none": some providers
// reject any tool_choice but "auto" (e.g. OpenCode Go's muse-ember-1.1
// upstream returns HTTP 400), which fails the whole turn. Omitting tools
// entirely is equivalent — the model cannot call tools it was not offered.
const _toolFields = (opts) =>
  opts.tools?.length && opts.toolChoice !== ToolChoice.None
    ? { tools: opts.tools.map((tool) => ({ type: "function", function: tool })), tool_choice: opts.toolChoice }
    : {};

export const basicOpenAIBody = (_config, messages, opts) => ({
  model: _config.model,
  messages,
  stream: true,
  ...tokenCap(opts),
});

export const createOpenAIChatAdapter = ({
  id,
  logNs,
  defaultBaseUrl,
  buildBody = basicOpenAIBody,
  thinkingOff = null,
  settings,
}) => {
  const call = (config, messages, opts) => {
    const base = defaultBaseUrl
      ? resolveProviderBaseUrl(config.baseUrl ?? "", defaultBaseUrl)
      : (config.baseUrl ?? "").replace(/\/$/, "");
    const stdHeaders = {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    };
    if (config.apiKey) stdHeaders["Authorization"] = `Bearer ${config.apiKey}`;
    return fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: withExtras(stdHeaders, config),
      body: JSON.stringify({
        ...buildBody(config, messages.map(_toOpenAIMessage), opts),
        ...(opts.disableThinking ? thinkingOff : {}),
        ..._toolFields(opts),
      }),
      signal: opts.signal,
    });
  };

  const stream = async function* (config, messages, opts) {
    let res;
    try {
      res = await call(config, messages, opts);
    } catch (err) {
      console.warn(logNs, "request failed", err);
      yield { kind: ChunkKind.Error, message: "AI request failed" };
      return;
    }
    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => "");
      console.warn(logNs, `bad response ${res.status}`, errBody.slice(0, 200));
      yield { kind: ChunkKind.Error, message: `Provider returned ${res.status}` };
      return;
    }
    const split = makeSplitter();
    const toolCalls = [];
    let finishReason;
    let textOut = false;
    let stopped = false;

    for await (const ev of readSse(res.body)) {
      if (ev.data === "[DONE]") break;
      let payload;
      try {
        payload = JSON.parse(ev.data);
      } catch {
        continue;
      }
      const choice = payload.choices?.[0];
      if (!choice) continue;

      const reason = pickReason(choice.delta);
      if (reason) yield { kind: ChunkKind.Thinking, text: reason };

      for (const delta of choice.delta?.tool_calls ?? []) _collectToolCall(toolCalls, delta);

      const raw = choice.delta?.content;
      if (raw) {
        const parts = split(raw);
        if (parts.think) yield { kind: ChunkKind.Thinking, text: parts.think };
        if (parts.text) {
          textOut = true;
          yield { kind: ChunkKind.Text, text: parts.text };
        }
        if (parts.stopped) {
          stopped = true;
          finishReason = finishReason ?? "stop";
          break;
        }
      }
      if (choice.finish_reason) finishReason = choice.finish_reason;
    }

    const calls = _finishedCalls(toolCalls);
    if (calls.length) yield { kind: ChunkKind.ToolCalls, calls };
    else if (!textOut) console.warn(logNs, "no text emitted", { finishReason });
    yield { kind: ChunkKind.Done, finishReason: stopped ? "stop" : finishReason };
  };

  return { id, stream, settings, supportsTools: true };
};
