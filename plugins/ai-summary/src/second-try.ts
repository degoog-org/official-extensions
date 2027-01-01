import { ChunkKind } from "../providers/index.ts";

const LOG_NS = "ai-summary:pipeline";

const _isAnswer = ({ kind, text }) =>
  kind === ChunkKind.ToolCalls ||
  kind === ChunkKind.Error ||
  (kind === ChunkKind.Text && text.trim() !== "");

export const withSecondTry = (stream) =>
  async function* (config, messages, opts) {
    const isAuto = !opts.enableThinking && !opts.disableThinking;
    let hasThought = false;
    let hasAnswer = false;
    let done = null;
    for await (const chunk of stream(config, messages, opts)) {
      if (chunk.kind === ChunkKind.Thinking) hasThought = true;
      if (_isAnswer(chunk)) hasAnswer = true;
      if (chunk.kind === ChunkKind.Done) done = chunk;
      else yield chunk;
    }
    if (isAuto && hasThought && !hasAnswer && !opts.signal?.aborted) {
      console.warn(LOG_NS, "only thoughts, asking again without thinking");
      yield* stream(config, messages, { ...opts, disableThinking: true });
      return;
    }
    if (done) yield done;
  };
