import { ChatRole, ChunkKind } from "../providers/index.js";
import { callTool, listOpenAITools, McpTool } from "./mcp.js";

const MAX_TOOL_ROUNDS = 4;
const MAX_RESULT_CHARS = 12_000;
const MAX_NEW_SOURCES_PER_CALL = 8;

const _parseArgs = (raw) => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const _host = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const _clip = (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text);

const _foundIn = (name, structured) => {
  if (name === McpTool.Search) return structured?.results ?? [];
  if (name === McpTool.Scrape) return (structured?.sources ?? []).filter((s) => s?.ok);
  return [];
};

const _snippetOf = (row) => row.snippet || row.chunks?.[0]?.text || "";

const _adoptSources = (name, structured, book) => {
  const added = [];
  const touched = [];
  const lines = [];
  for (const row of _foundIn(name, structured).slice(0, MAX_NEW_SOURCES_PER_CALL)) {
    const url = row.finalUrl || row.url;
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) continue;
    let index = book.byUrl.get(url);
    const src = { i: index, u: url, t: row.title || "", h: _host(url), s: _clip(_snippetOf(row), 300), f: "" };
    if (!index) {
      index = book.next++;
      book.byUrl.set(url, index);
      src.i = index;
      added.push(src);
    }
    if (!touched.some((t) => t.i === index)) touched.push(src);
    if (row.id) lines.push(`${row.id} is [${index}] ${url}`);
  }
  return { added, touched, map: lines.join("\n") };
};

const _countOf = (name, structured) => {
  if (name === McpTool.Search) return Array.isArray(structured?.results) ? structured.results.length : null;
  if (name === McpTool.Scrape) return Array.isArray(structured?.sources) ? _foundIn(name, structured).length : null;
  return null;
};

const _toolMessage = (call, result, map) => {
  const body = map ? [`Cite with these numbers:\n${map}`] : [];
  body.push(result.text || (result.isError ? "Tool failed" : "No results"));
  if (result.structured && !result.isError) body.push(JSON.stringify(result.structured));
  return { role: ChatRole.Tool, tool_call_id: call.id, content: _clip(body.join("\n\n"), MAX_RESULT_CHARS) };
};

const _statusOf = (name, args) => {
  if (name === McpTool.Search) return { key: "tool-search", detail: String(args?.query ?? "") };
  if (name === McpTool.Scrape) {
    const hosts = (Array.isArray(args?.urls) ? args.urls : []).map(_host).filter(Boolean);
    return { key: "tool-read", detail: [...new Set(hosts)].join(", ") };
  }
  return { key: "tool-other", detail: name };
};

export const newSourceBook = (sources) => {
  const byUrl = new Map();
  let highest = 0;
  for (const s of sources) {
    const index = Number(s.i ?? s.index);
    const url = s.u ?? s.url;
    if (!Number.isInteger(index) || typeof url !== "string") continue;
    byUrl.set(url, index);
    highest = Math.max(highest, index);
  }
  return { byUrl, next: highest + 1 };
};

const FINAL_ANSWER = "Tool use is finished. Write the final answer now using the evidence already available. If it does not establish the answer, say what is missing. Do not request or describe another tool call.";

const _finalHistory = (messages) => messages[0]?.role === ChatRole.System
  ? [{ ...messages[0], content: `${messages[0].content}\n\n${FINAL_ANSWER}` }, ...messages.slice(1)]
  : [{ role: ChatRole.System, content: FINAL_ANSWER }, ...messages];

const _finishWithoutTools = async function* (streamRound, history) {
  let text = "";
  let done;
  for await (const ch of streamRound(_finalHistory(history), null, "none")) {
    if (ch.kind === ChunkKind.Text) text += ch.text;
    else if (ch.kind === ChunkKind.Done) done = ch;
    else if (ch.kind === ChunkKind.Error) {
      yield ch;
      return;
    }
  }
  const answer = text.replace(/<tool_call(?:\s[^>]*)?>[\s\S]*?(?:<\/tool_call>|$)/gi, "").trim();
  if (answer) yield { kind: ChunkKind.Text, text: answer };
  if (done) yield done;
};

export const runToolLoop = async function* ({ streamRound, messages, mcp, book, signal }) {
  const tools = await listOpenAITools(mcp, signal).catch((err) => {
    console.warn("ai-summary:tools", "tool list unavailable", err?.message ?? err);
    return [];
  });
  let history = [...messages];
  for (let round = 0; ; round++) {
    if (round >= MAX_TOOL_ROUNDS) {
      yield* _finishWithoutTools(streamRound, history);
      return;
    }
    let calls = null;
    let spoke = "";
    for await (const ch of streamRound(history, tools.length ? tools : null, "auto")) {
      if (ch.kind === ChunkKind.ToolCalls) {
        calls = ch.calls;
        continue;
      }
      if (ch.kind === ChunkKind.Text) spoke += ch.text;
      if (ch.kind === ChunkKind.Done && calls?.length) continue;
      yield ch;
    }
    if (!calls?.length) return;
    if (spoke) yield { kind: ChunkKind.Discard };
    history = [
      ...history,
      {
        role: ChatRole.Assistant,
        content: spoke || null,
        tool_calls: calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.arguments } })),
      },
    ];
    for (const call of calls) {
      const args = _parseArgs(call.arguments);
      yield { kind: ChunkKind.ToolStatus, status: _statusOf(call.name, args) };
      const result = args
        ? await callTool(mcp, call.name, args, signal)
        : { isError: true, text: "Tool arguments were not valid JSON", structured: null };
      const { added, touched, map } = result.isError
        ? { added: [], touched: [], map: "" }
        : _adoptSources(call.name, result.structured, book);
      if (added.length) yield { kind: ChunkKind.Sources, sources: added };
      yield {
        kind: ChunkKind.ToolResult,
        result: {
          ..._statusOf(call.name, args),
          ok: !result.isError,
          count: result.isError ? 0 : _countOf(call.name, result.structured),
          sources: touched,
        },
      };
      history.push(_toolMessage(call, result, map));
    }
  }
};
