import { ChunkKind, pickAdapter, sessionTag } from "../providers/index.js";
import { mcpEnabled } from "./mcp.js";
import { newSourceBook, runToolLoop } from "./tools.js";

const LOG_NS = "ai-summary:pipeline";
const THINK_ONLY_MS = 45_000;
const encoder = new TextEncoder();

export const writeSse = (controller, event, data) => {
  const payload = typeof data === "string" ? data : JSON.stringify(data ?? {});
  controller.enqueue(encoder.encode(`event: ${event}\ndata: ${payload}\n\n`));
};

export const sseResponse = (body) =>
  new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });

const pump = async (iter, controller) => {
  let errored = false;
  let finishReason;
  let text = "";
  const found = [];
  const tools = [];
  for await (const ch of iter) {
    if (ch.kind === ChunkKind.Discard) {
      text = "";
      writeSse(controller, "discard", {});
    } else if (ch.kind === ChunkKind.Text) {
      text += ch.text;
      writeSse(controller, "delta", { text: ch.text });
    } else if (ch.kind === ChunkKind.Thinking) {
      writeSse(controller, "thinking", { text: ch.text });
    } else if (ch.kind === ChunkKind.ToolStatus) {
      writeSse(controller, "tool", ch.status);
    } else if (ch.kind === ChunkKind.ToolResult) {
      tools.push(ch.result);
      writeSse(controller, "tool_result", ch.result);
    } else if (ch.kind === ChunkKind.Sources) {
      found.push(...ch.sources);
      writeSse(controller, "sources", { sources: ch.sources });
    } else if (ch.kind === ChunkKind.Error) {
      errored = true;
      writeSse(controller, "error", { message: ch.message });
    } else if (ch.kind === ChunkKind.Done) {
      finishReason = ch.finishReason;
    }
  }
  return { finishReason, errored, text, found, tools };
};

const CACHE_WITH_SOURCES = "ai-summary:v2:";

const _toCache = (text, found, tools) =>
  found.length || tools.length ? CACHE_WITH_SOURCES + JSON.stringify({ text, found, tools }) : text;

const _list = (v) => (Array.isArray(v) ? v : []);

const _fromCache = (cached) => {
  if (typeof cached !== "string" || !cached.startsWith(CACHE_WITH_SOURCES)) return { text: cached, found: [], tools: [] };
  try {
    const parsed = JSON.parse(cached.slice(CACHE_WITH_SOURCES.length));
    return { text: String(parsed.text ?? ""), found: _list(parsed.found), tools: _list(parsed.tools) };
  } catch (err) {
    console.warn(LOG_NS, "unreadable cached summary", err);
    return { text: "", found: [], tools: [] };
  }
};

export const runStream = (
  messages,
  maxTokens,
  cacheKey,
  settings,
  cache,
  sessionSeed = "",
  language = "",
  sources = [],
) => {
  const adapter = pickAdapter(settings.provider, settings.openAICompatProvider);
  const toolsOn = Boolean(adapter.supportsTools) && mcpEnabled(settings.mcp);
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), settings.timeoutMs);
  let cancelled = false;

  const body = new ReadableStream({
    async start(rawController) {
      const controller = {
        enqueue: (chunk) => { if (!cancelled) rawController.enqueue(chunk); },
        close: () => { if (!cancelled) rawController.close(); },
      };
      let watchdog = null;
      try {
        if (cacheKey && cache) {
          const cached = await cache.get(cacheKey);
          if (cached) {
            const hit = _fromCache(cached);
            if (hit.text) {
              if (hit.found.length) writeSse(controller, "sources", { sources: hit.found });
              for (const result of hit.tools) writeSse(controller, "tool_result", result);
              writeSse(controller, "delta", { text: hit.text });
              writeSse(controller, "done", { finishReason: "cache", tools: toolsOn });
              return;
            }
          }
        }
        if (settings.disableThinking) {
          watchdog = setTimeout(() => {
            console.warn(LOG_NS, "no text within window, aborting");
            abort.abort();
          }, THINK_ONLY_MS);
        }
        const config = {
          baseUrl: settings.baseUrl,
          model: settings.model,
          apiKey: settings.apiKey,
          extraHeaders: settings.extraHeaders,
          sessionId: sessionTag(sessionSeed),
        };
        const opts = {
          maxTokens,
          enableThinking: settings.enableThinking,
          disableThinking: settings.disableThinking,
          reasoningEffort: settings.reasoningEffort,
          tokenParam: settings.tokenParam,
          sendBrowserLanguage: settings.sendBrowserLanguage,
          language,
          signal: abort.signal,
        };
        const iter = toolsOn
          ? runToolLoop({
              streamRound: (history, tools, toolChoice) => adapter.stream(config, history, { ...opts, tools, toolChoice }),
              messages,
              mcp: settings.mcp,
              book: newSourceBook(sources),
              signal: abort.signal,
            })
          : adapter.stream(config, messages, opts);
        const wrapped = (async function* () {
          for await (const ch of iter) {
            if (watchdog && (ch.kind === ChunkKind.Text || ch.kind === ChunkKind.ToolStatus)) {
              clearTimeout(watchdog);
              watchdog = null;
            }
            yield ch;
          }
        })();
        const out = await pump(wrapped, controller);
        if (out.errored) return;
        if (!out.text.trim()) {
          writeSse(controller, "error", { message: "Model produced no answer" });
          return;
        }
        if (cacheKey && cache) {
          try {
            await cache.set(cacheKey, _toCache(out.text, out.found, out.tools));
          } catch (err) {
            console.warn(LOG_NS, "cache set failed", err);
          }
        }
        writeSse(controller, "done", { finishReason: out.finishReason ?? "stop", tools: toolsOn });
      } catch (err) {
        if (cancelled) return;
        console.warn(LOG_NS, "stream failed", err);
        try { writeSse(controller, "error", { message: "Stream failed" }); } catch {}
      } finally {
        if (watchdog) clearTimeout(watchdog);
        clearTimeout(timeout);
        try { controller.close(); } catch {}
      }
    },
    cancel() {
      cancelled = true;
      clearTimeout(timeout);
      abort.abort();
    },
  });

  return sseResponse(body);
};
