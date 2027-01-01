import { resolveProviderBaseUrl } from "./base-url.ts";
import { withExtras } from "./headers.ts";
import { reason, troubleIn } from "../../providers/send.ts";
import { readSse } from "./sse.ts";
import { parseToolArgs } from "./tool-args.ts";
import {
  ANTHROPIC_DEFAULT_BASE,
  ANTHROPIC_VERSION,
  ChatRole,
  ChunkKind,
  ProviderId,
  ToolChoice,
} from "./types.ts";

const LOG_NS = "ai-summary:anthropic";
const THINKING_BUDGET = 1024;
const TOOL_CHOICE = Object.freeze({ [ToolChoice.Auto]: "auto", [ToolChoice.None]: "none" });

const _assistantBlocks = (m) => [
  ...(m.content ? [{ type: "text", text: m.content }] : []),
  ...m.toolCalls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: parseToolArgs(c.arguments) ?? {} })),
];

const _isToolResults = (turn) =>
  turn?.role === "user" && Array.isArray(turn.content) && turn.content.every((b) => b.type === "tool_result");

const _pushToolResult = (turns, m) => {
  const block = { type: "tool_result", tool_use_id: m.toolCallId, content: m.content };
  const last = turns.at(-1);
  if (_isToolResults(last)) last.content.push(block);
  else turns.push({ role: "user", content: [block] });
};

const toAnthropicMsgs = (messages) => {
  let system = "";
  const turns = [];
  for (const m of messages) {
    if (m.role === ChatRole.System) {
      system += (system ? "\n\n" : "") + m.content;
      continue;
    }
    if (m.role === ChatRole.Tool) {
      _pushToolResult(turns, m);
      continue;
    }
    if (m.toolCalls?.length) {
      turns.push({ role: "assistant", content: m.replay ?? _assistantBlocks(m) });
      continue;
    }
    turns.push({
      role: m.role === ChatRole.Assistant ? "assistant" : "user",
      content: m.content,
    });
  }
  return { system, turns };
};

const callAnthropic = async (config, messages, opts) => {
  const base = resolveProviderBaseUrl(config.baseUrl ?? "", ANTHROPIC_DEFAULT_BASE);
  const { system, turns } = toAnthropicMsgs(messages);
  const body = {
    model: config.model,
    max_tokens: opts.maxTokens,
    stream: true,
    messages: turns,
  };
  if (system) body["system"] = system;
  if (opts.enableThinking) {
    body["thinking"] = { type: "enabled", budget_tokens: THINKING_BUDGET };
  } else if (opts.disableThinking) {
    body["thinking"] = { type: "disabled" };
  }
  if (opts.tools?.length) {
    body["tools"] = opts.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
    body["tool_choice"] = { type: TOOL_CHOICE[opts.toolChoice] ?? TOOL_CHOICE[ToolChoice.Auto] };
  }
  return fetch(`${base}/messages`, {
    method: "POST",
    headers: withExtras({
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "x-api-key": config.apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    }, config),
    body: JSON.stringify(body),
    signal: opts.signal,
  });
};

const _openBlock = (block) => {
  if (block.type === "tool_use") return { type: "tool_use", id: block.id, name: block.name, json: "" };
  if (block.type === "thinking") return { type: "thinking", thinking: block.thinking ?? "", signature: block.signature ?? "" };
  if (block.type === "text") return { type: "text", text: block.text ?? "" };
  return { ...block };
};

const _growBlock = (block, d) => {
  if (!block) return;
  if (d.type === "input_json_delta" && block.type === "tool_use") block.json += d.partial_json ?? "";
  else if (d.type === "text_delta" && block.type === "text") block.text += d.text ?? "";
  else if (d.type === "thinking_delta" && block.type === "thinking") block.thinking += d.thinking ?? "";
  else if (d.type === "signature_delta" && block.type === "thinking") block.signature = d.signature ?? "";
};

const _replayBlock = (block) => {
  if (block.type !== "tool_use") return block;
  return { type: "tool_use", id: block.id, name: block.name, input: parseToolArgs(block.json) ?? {} };
};

const _toolTurn = (blocks) => {
  const kept = blocks.filter((b) => b && !(b.type === "text" && !b.text));
  const calls = kept
    .filter((b) => b.type === "tool_use" && b.name)
    .map((b) => ({ id: b.id, name: b.name, arguments: b.json || "{}" }));
  return calls.length ? { calls, replay: kept.map(_replayBlock) } : null;
};

export const streamAnthropic = async function* (config, messages, opts) {
  let res;
  try {
    res = await callAnthropic(config, messages, opts);
  } catch (err) {
    console.warn(LOG_NS, "request failed", reason(err));
    yield { kind: ChunkKind.Error, message: "AI request failed" };
    return;
  }
  if (!res.ok || !res.body) {
    console.warn(LOG_NS, "bad response", await troubleIn(res));
    yield { kind: ChunkKind.Error, message: `Provider returned ${res.status}` };
    return;
  }
  let finishReason;
  const blocks = [];
  for await (const ev of readSse(res.body)) {
    let payload;
    try {
      payload = JSON.parse(ev.data);
    } catch {
      continue;
    }
    if (payload.type === "content_block_start" && payload.content_block) {
      blocks[payload.index] = _openBlock(payload.content_block);
    } else if (payload.type === "content_block_delta" && payload.delta) {
      const d = payload.delta;
      _growBlock(blocks[payload.index], d);
      if (d.type === "thinking_delta" && d.thinking) {
        yield { kind: ChunkKind.Thinking, text: d.thinking };
        continue;
      }
      if (d.type === "text_delta" && d.text) {
        yield { kind: ChunkKind.Text, text: d.text };
      }
    } else if (payload.type === "message_delta" && payload.delta?.stop_reason) {
      finishReason = payload.delta.stop_reason;
    } else if (payload.type === "message_stop") {
      break;
    }
  }
  const turn = _toolTurn(blocks);
  if (turn) yield { kind: ChunkKind.ToolCalls, ...turn };
  yield { kind: ChunkKind.Done, finishReason };
};

export const anthropicAdapter = {
  id: ProviderId.Anthropic,
  stream: streamAnthropic,
  supportsTools: true,
  settings: {
    label: "Anthropic Claude",
    requires: { baseUrl: false, apiKey: true },
    notes:
      "Needs a key from [Anthropic](https://console.anthropic.com/settings/keys). A blank base URL uses `https://api.anthropic.com/v1`. Thinking spends a 1024 token budget, so keep **Max tokens** well above that.",
    fields: [],
  },
};
