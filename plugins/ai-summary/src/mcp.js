import { readSse } from "../providers/sse.js";

const LOG_NS = "ai-summary:mcp";
const PROTOCOL_VERSION = "2025-06-18";
const SESSION_HEADER = "mcp-session-id";
const CALL_TIMEOUT_MS = 60_000;
const LIST_TIMEOUT_MS = 10_000;
const TOOLS_TTL_MS = 5 * 60 * 1000;
const SESSION_NOT_FOUND = 404;
const FAILURE_COOLDOWN_MS = 30_000;

export const McpTool = Object.freeze({
  Search: "search",
  Scrape: "scrape",
});

const ALLOWED_TOOLS = new Set(Object.values(McpTool));

const state = { key: "", session: "", tools: null, toolsAt: 0, failedAt: 0, nextId: 1 };

const _keyOf = (config) => `${config.url}|${config.authToken}`;

const _headers = (config) => {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": PROTOCOL_VERSION,
  };
  if (config.authToken) headers["Authorization"] = `Bearer ${config.authToken}`;
  if (state.session) headers[SESSION_HEADER] = state.session;
  return headers;
};

const _timedSignal = (signal, ms) => {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
};

const _readReply = async (res, id) => {
  const type = res.headers.get("content-type") || "";
  if (type.includes("text/event-stream") && res.body) {
    for await (const ev of readSse(res.body)) {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        continue;
      }
      if (msg?.id === id) return msg;
    }
    return null;
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

const _post = async (config, body, signal, timeoutMs) => {
  const res = await fetch(config.url, {
    method: "POST",
    headers: _headers(config),
    body: JSON.stringify(body),
    redirect: "error",
    signal: _timedSignal(signal, timeoutMs),
  });
  const session = res.headers.get(SESSION_HEADER);
  if (session) state.session = session;
  return res;
};

const _rpc = async (config, method, params, signal, timeoutMs) => {
  const id = state.nextId++;
  const res = await _post(config, { jsonrpc: "2.0", id, method, params }, signal, timeoutMs);
  if (res.status === SESSION_NOT_FOUND && state.session) {
    await res.body?.cancel().catch(() => {});
    return { expired: true };
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new Error(`MCP ${method} returned ${res.status}`);
  }
  const reply = await _readReply(res, id);
  if (!reply) throw new Error(`MCP ${method} gave no reply`);
  if (reply.error) throw new Error(`MCP ${method}: ${reply.error.message ?? "request failed"}`);
  return { result: reply.result };
};

async function _connect(config, signal) {
  state.session = "";
  const out = await _rpc(
    config,
    "initialize",
    {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "degoog-ai-summary", version: "1" },
    },
    signal,
    LIST_TIMEOUT_MS,
  );
  if (out.expired) throw new Error("MCP initialize was refused");
  const res = await _post(
    config,
    { jsonrpc: "2.0", method: "notifications/initialized" },
    signal,
    LIST_TIMEOUT_MS,
  );
  await res.body?.cancel().catch(() => {});
  state.key = _keyOf(config);
}

const _request = async (config, method, params, signal, timeoutMs) => {
  if (state.key !== _keyOf(config) || !state.session) await _connect(config, signal);
  const first = await _rpc(config, method, params, signal, timeoutMs);
  if (!first.expired) return first.result;
  await _connect(config, signal);
  const second = await _rpc(config, method, params, signal, timeoutMs);
  if (second.expired) throw new Error("MCP session kept expiring");
  return second.result;
};

export const mcpEnabled = (config) => Boolean(config?.url);

export const listOpenAITools = async (config, signal) => {
  const fresh = state.tools && state.key === _keyOf(config) && Date.now() - state.toolsAt < TOOLS_TTL_MS;
  if (fresh) return state.tools;
  if (Date.now() - state.failedAt < FAILURE_COOLDOWN_MS) throw new Error("MCP recently unavailable");
  let result;
  try {
    result = await _request(config, "tools/list", {}, signal, LIST_TIMEOUT_MS);
  } catch (err) {
    if (!signal?.aborted) state.failedAt = Date.now();
    throw err;
  }
  state.failedAt = 0;
  state.tools = (result?.tools ?? [])
    .filter((tool) => ALLOWED_TOOLS.has(tool?.name))
    .map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description || tool.title || tool.name,
        parameters: tool.inputSchema || { type: "object", properties: {} },
      },
    }));
  state.toolsAt = Date.now();
  return state.tools;
};

export const callTool = async (config, name, args, signal) => {
  if (!ALLOWED_TOOLS.has(name)) return { isError: true, text: `Tool ${name} is not available`, structured: null };
  try {
    const result = await _request(config, "tools/call", { name, arguments: args }, signal, CALL_TIMEOUT_MS);
    const text = (result?.content ?? [])
      .filter((part) => part?.type === "text")
      .map((part) => part.text)
      .join("\n");
    return { isError: Boolean(result?.isError), text, structured: result?.structuredContent ?? null };
  } catch (err) {
    console.warn(LOG_NS, `${name} failed`, err?.message ?? err);
    return { isError: true, text: `Tool ${name} failed`, structured: null };
  }
};

export const forgetMcp = () => {
  state.key = "";
  state.session = "";
  state.tools = null;
  state.toolsAt = 0;
  state.failedAt = 0;
};
