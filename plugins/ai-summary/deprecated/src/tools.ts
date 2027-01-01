import {
  ChatRole,
  ChunkKind,
  parseToolArgs,
  ToolChoice,
} from "../providers/index.ts";
import { callTool, McpTool } from "./mcp.ts";
import { FINAL_ANSWER_PROMPT, withSystemNote } from "./prompt.ts";
import { citedSource, hostOf } from "./sources.ts";

const MAX_TOOL_ROUNDS = 4;
const MAX_RESULT_CHARS = 12_000;
const MAX_NEW_SOURCES_PER_CALL = 8;
const OUTPUT_OPEN = "<tool_output>";
const OUTPUT_CLOSE = "</tool_output>";

const _clip = (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text);

const _rowsOf = (list, keep = () => true) => (Array.isArray(list) ? list.filter((row) => row && keep(row)) : null);

const TOOL_VIEWS = Object.freeze({
  [McpTool.Search]: {
    key: "tool-search",
    detail: (args) => String(args?.query ?? ""),
    rows: (structured) => _rowsOf(structured?.results),
  },
  [McpTool.Scrape]: {
    key: "tool-read",
    detail: (args) => [...new Set((Array.isArray(args?.urls) ? args.urls : []).map(hostOf).filter(Boolean))].join(", "),
    rows: (structured) => _rowsOf(structured?.sources, (row) => row.ok),
  },
});

const _viewOf = (name) =>
  TOOL_VIEWS[name] ?? { key: "tool-other", detail: () => name, rows: () => null };

const _snippetOf = (row) => row.snippet || row.chunks?.[0]?.text || "";

const _adoptSources = (rows, book) => {
  const added = [];
  const touched = [];
  const lines = [];
  for (const row of rows.slice(0, MAX_NEW_SOURCES_PER_CALL)) {
    const url = row.finalUrl || row.url;
    const known = book.byUrl.get(url);
    const src = citedSource(known ?? book.next, url, row.title, _clip(_snippetOf(row), 300));
    if (!src) continue;
    if (!known) {
      book.byUrl.set(url, book.next++);
      added.push(src);
    }
    if (!touched.some((t) => t.i === src.i)) touched.push(src);
    if (row.id) lines.push(`${row.id} is [${src.i}] ${url}`);
  }
  return { added, touched, map: lines.join("\n") };
};

const _toolMessage = (call, result, map) => {
  const evidence = [result.text || (result.isError ? "Tool failed" : "No results")];
  if (result.structured && !result.isError) evidence.push(JSON.stringify(result.structured));
  const quoted = _clip(evidence.join("\n\n"), MAX_RESULT_CHARS).replaceAll(OUTPUT_CLOSE, "");
  const head = map ? `Cite with these numbers:\n${map}\n\n` : "";
  return {
    role: ChatRole.Tool,
    toolCallId: call.id,
    name: call.name,
    content: `${head}${OUTPUT_OPEN}\n${quoted}\n${OUTPUT_CLOSE}`,
  };
};

export const newSourceBook = (sources) => {
  const byUrl = new Map();
  let highest = 0;
  for (const s of sources) {
    const src = citedSource(Number(s?.i ?? s?.index), s?.u ?? s?.url);
    if (!src) continue;
    byUrl.set(src.u, src.i);
    highest = Math.max(highest, src.i);
  }
  return { byUrl, next: highest + 1 };
};

const _round = async function* (chunks, turn) {
  for await (const ch of chunks) {
    if (ch.kind === ChunkKind.ToolCalls) {
      turn.calls = ch.calls;
      turn.replay = ch.replay;
      continue;
    }
    if (ch.kind === ChunkKind.Text) turn.spoke += ch.text;
    if (ch.kind === ChunkKind.Done && turn.calls.length) continue;
    yield ch;
  }
};

const _runCall = async function* (call, mcp, book, signal) {
  const view = _viewOf(call.name);
  const args = parseToolArgs(call.arguments);
  const status = { key: view.key, detail: view.detail(args, call.name) };
  yield { kind: ChunkKind.ToolStatus, status };
  const result = args
    ? await callTool(mcp, call.name, args, signal)
    : { isError: true, text: "Tool arguments were not valid JSON", structured: null };
  const rows = result.isError ? null : view.rows(result.structured);
  const { added, touched, map } = _adoptSources(rows ?? [], book);
  if (added.length) yield { kind: ChunkKind.Sources, sources: added };
  yield {
    kind: ChunkKind.ToolResult,
    result: { ...status, ok: !result.isError, count: result.isError ? 0 : (rows?.length ?? null), sources: touched },
  };
  return _toolMessage(call, result, map);
};

export const runToolLoop = async function* ({ streamRound, messages, tools, mcp, book, signal }) {
  let history = [...messages];
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const last = round === MAX_TOOL_ROUNDS;
    const turn = { calls: [], replay: undefined, spoke: "" };
    const asked = last ? withSystemNote(history, FINAL_ANSWER_PROMPT) : history;
    yield* _round(streamRound(asked, tools, last ? ToolChoice.None : ToolChoice.Auto), turn);
    if (last || !turn.calls.length || signal?.aborted) return;
    if (turn.spoke) yield { kind: ChunkKind.Discard };
    history = [...history, { role: ChatRole.Assistant, content: turn.spoke, toolCalls: turn.calls, replay: turn.replay }];
    for (const call of turn.calls) history.push(yield* _runCall(call, mcp, book, signal));
  }
};
