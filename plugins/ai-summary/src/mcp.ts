import { reason, send } from "../providers/send.ts";
import { readSse } from "../providers/sse.ts";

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

const state = { key: "", session: "", ready: false, tools: null, toolsAt: 0, failedAt: 0, nextId: 1, epoch: 0 };
let _pending = null;

const _trouble = (code) => Object.assign(new Error(code), { code });

const _keyOf = (config) => `${config.url}|${config.authToken}`;

const _drain = (res) => res.body?.cancel().catch(() => {});

const _headers = (config, session) => {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": PROTOCOL_VERSION,
  };
  if (config.authToken) headers["Authorization"] = `Bearer ${config.authToken}`;
  if (session) headers[SESSION_HEADER] = session;
  return headers;
};

const _timedSignal = (signal, ms) => {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
};

const _post = (config, session, body, signal, timeoutMs) =>
  send(config.url, {
    method: "POST",
    headers: _headers(config, session),
    body: JSON.stringify(body),
    redirect: "error",
    signal: _timedSignal(signal, timeoutMs),
  });

const _findReply = async (res, id) => {
  const type = res.headers.get("content-type") || "";
  if (!type.includes("text/event-stream") || !res.body) {
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  for await (const ev of readSse(res.body)) {
    try {
      const msg = JSON.parse(ev.data);
      if (msg?.id === id) return msg;
    } catch {}
  }
  return null;
};

const _readReply = async (res, id, method) => {
  try {
    const reply = await _findReply(res, id);
    if (!reply) throw _trouble(`MCP ${method} gave no reply`);
    if (reply.error) throw _trouble(`MCP ${method} was refused`);
    return reply.result;
  } finally {
    await _drain(res);
  }
};

const _rpc = async (config, session, method, params, signal, timeoutMs) => {
  const id = state.nextId++;
  const res = await _post(config, session, { jsonrpc: "2.0", id, method, params }, signal, timeoutMs);
  if (res.status === SESSION_NOT_FOUND && session) {
    await _drain(res);
    return { expired: true };
  }
  if (!res.ok) {
    await _drain(res);
    throw _trouble(`MCP ${method} returned ${res.status}`);
  }
  return { result: await _readReply(res, id, method) };
};

const _connect = async (config) => {
  const id = state.nextId++;
  const res = await _post(
    config,
    "",
    {
      jsonrpc: "2.0",
      id,
      method: "initialize",
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "degoog-ai-summary", version: "1" },
      },
    },
    null,
    LIST_TIMEOUT_MS,
  );
  if (!res.ok) {
    await _drain(res);
    throw _trouble(`MCP initialize returned ${res.status}`);
  }
  const session = res.headers.get(SESSION_HEADER) || "";
  await _readReply(res, id, "initialize");
  const ack = await _post(config, session, { jsonrpc: "2.0", method: "notifications/initialized" }, null, LIST_TIMEOUT_MS);
  await _drain(ack);
  return session;
};

const _sessionFor = (config, stale) => {
  const key = _keyOf(config);
  if (state.ready && state.key === key && state.session !== stale) return Promise.resolve(state.session);
  if (_pending?.key === key) return _pending.promise;
  const epoch = state.epoch;
  const promise = _connect(config)
    .then((session) => {
      if (epoch === state.epoch) Object.assign(state, { key, session, ready: true });
      return session;
    })
    .finally(() => {
      if (_pending?.promise === promise) _pending = null;
    });
  _pending = { key, promise };
  return promise;
};

const _request = async (config, method, params, signal, timeoutMs) => {
  const session = await _sessionFor(config);
  const first = await _rpc(config, session, method, params, signal, timeoutMs);
  if (!first.expired) return first.result;
  const renewed = await _sessionFor(config, session);
  const second = await _rpc(config, renewed, method, params, signal, timeoutMs);
  if (second.expired) throw _trouble("MCP session kept expiring");
  return second.result;
};

export const mcpEnabled = (config) => Boolean(config?.url);

export const listTools = async (config, signal) => {
  const fresh = state.tools && state.key === _keyOf(config) && Date.now() - state.toolsAt < TOOLS_TTL_MS;
  if (fresh) return state.tools;
  if (Date.now() - state.failedAt < FAILURE_COOLDOWN_MS)
    throw _trouble("MCP recently unavailable");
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
      name: tool.name,
      description: tool.description || tool.title || tool.name,
      parameters: tool.inputSchema || { type: "object", properties: {} },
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
    if (!signal?.aborted) console.warn(LOG_NS, `${name} failed`, reason(err));
    return { isError: true, text: `Tool ${name} failed`, structured: null };
  }
};

export const forgetMcp = () => {
  _pending = null;
  Object.assign(state, { key: "", session: "", ready: false, tools: null, toolsAt: 0, failedAt: 0, epoch: state.epoch + 1 });
};
