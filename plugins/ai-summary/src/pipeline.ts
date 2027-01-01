import {
  adapterSupportsTools,
  ChunkKind,
  pickAdapter,
  reason,
  sessionTag,
} from "../providers/index.ts";
import { listTools, mcpEnabled } from "./mcp.ts";
import { withSecondTry } from "./second-try.ts";
import { newSourceBook, runToolLoop } from "./tools.ts";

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
      writeSse(controller, "tool_result", ch.result);
    } else if (ch.kind === ChunkKind.Sources) {
      writeSse(controller, "sources", { sources: ch.sources });
    } else if (ch.kind === ChunkKind.Error) {
      errored = true;
      writeSse(controller, "error", { message: ch.message });
    } else if (ch.kind === ChunkKind.Done) {
      finishReason = ch.finishReason;
    }
  }
  return { finishReason, errored, text };
};

const _toolsFor = async (settings, signal) => {
  if (!adapterSupportsTools(settings.provider, settings.openAICompatProvider) || !mcpEnabled(settings.mcp)) return [];
  try {
    return await listTools(settings.mcp, signal);
  } catch (err) {
    console.warn(
      LOG_NS,
      "MCP tools unavailable, answering without them",
      reason(err),
    );
    return [];
  }
};

export const runStream = ({
  messages,
  withTools = null,
  maxTokens,
  cacheKey = null,
  settings,
  cache,
  sessionSeed = "",
  language = "",
  sources = [],
}) => {
  const adapter = pickAdapter(settings.provider, settings.openAICompatProvider);
  const abort = new AbortController();
  const timeout = setTimeout(() => {
    console.warn(
      LOG_NS,
      `no answer within ${settings.timeoutMs / 1000} seconds, aborting`,
    );
    abort.abort();
  }, settings.timeoutMs);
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
            writeSse(controller, "delta", { text: cached });
            writeSse(controller, "done", { finishReason: "cache" });
            return;
          }
        }
        const tools = withTools ? await _toolsFor(settings, abort.signal) : [];
        const toolsOn = tools.length > 0;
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
        const ask = withSecondTry(adapter.stream);
        const iter = toolsOn
          ? runToolLoop({
              streamRound: (history, offered, toolChoice) =>
                ask(config, history, { ...opts, tools: offered, toolChoice }),
              messages: withTools(messages),
              tools,
              mcp: settings.mcp,
              book: newSourceBook(sources),
              signal: abort.signal,
            })
          : ask(config, messages, opts);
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
            await cache.set(cacheKey, out.text);
          } catch (err) {
            console.warn(LOG_NS, "cache set failed", reason(err));
          }
        }
        writeSse(controller, "done", { finishReason: out.finishReason ?? "stop", tools: toolsOn });
      } catch (err) {
        if (cancelled) return;
        console.warn(LOG_NS, "stream failed", reason(err));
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
