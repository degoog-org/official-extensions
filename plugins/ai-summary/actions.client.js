import { isBusy, streamAnswer, WAITING } from "./stream.client.js";
import { richHtml } from "./rich.client.js";

const CLIPPED_HEIGHT = 160;
const WEB = /^https?:\/\//i;

const _play = async ({ el }, move) => {
  const moves = await import("./robot.client.js").catch(() => null);
  return moves?.[move](el.querySelector(".ai-robot"));
};

const _language = () => (navigator.language || "").split("-")[0].toLowerCase();

async function _focus({ el }, selector) {
  await Promise.resolve();
  el.querySelector(selector)?.focus({ preventScroll: true });
}

export const sourcesIn = ({ sources }, { state }) => state.sources ?? sources;

const _asSource = ({ i, u, t, h, s }) => ({
  index: Number(i),
  url: String(u ?? ""),
  title: String(t || ""),
  host: String(h || ""),
  snippet: String(s || ""),
  favicon: "",
});

const _isUsable = ({ index, url }) => Number.isInteger(index) && WEB.test(url);

const _stream = (props, ctx, path, body, onChange) =>
  streamAnswer({
    url: ctx.routeUrl(path),
    body: { ...body, language: _language() },
    signal: ctx.signal,
    t: ctx.t,
    onSources: (found) => {
      const known = sourcesIn(props, ctx);
      const isNew = ({ index }) =>
        known.every((source) => source.index !== index);
      ctx.state.sources = [
        ...known,
        ...found
          .map(_asSource)
          .filter((source) => _isUsable(source) && isNew(source)),
      ];
    },
    onChange: (answer) =>
      onChange({
        ...answer,
        html: richHtml(answer.text, sourcesIn(props, ctx), props.opensTabs),
      }),
  });

export function openSummary(ctx, wantsInput = false) {
  const { state } = ctx;
  if (state.isSquashed) _play(ctx, "revive");
  Object.assign(state, { isOpen: true, isSquashed: false, wantsInput });
  if (wantsInput && state.summary.status === "done") _focus(ctx, "textarea");
}

export function closeSummary(ctx) {
  Object.assign(ctx.state, { isOpen: false, wantsInput: false });
  _focus(ctx, ".ai-more");
}

export function pokeRobot(ctx) {
  const { state } = ctx;
  if (state.summary?.status !== "done") return;
  if (state.isSquashed) return openSummary(ctx);
  if (!state.isOpen) return;
  closeSummary(ctx);
  state.isSquashed = true;
  _play(ctx, "knockOut");
}

async function _settle(ctx, hadFocus) {
  const { el, state } = ctx;
  await Promise.resolve();
  const answer = el.querySelector(".ai-answer");
  if (!answer) return;
  state.isShort = answer.scrollHeight <= CLIPPED_HEIGHT;
  if (state.isOpen || state.isShort)
    openSummary(ctx, state.wantsInput && hadFocus);
}

const _isIdle = ({ el }) =>
  document.hasFocus() &&
  (document.activeElement === document.body ||
    el.contains(document.activeElement));

export async function startSummary(props, ctx, isPressed = false) {
  const { state } = ctx;
  if (state.summary && isBusy(state.summary)) return;
  Object.assign(state, {
    summary: WAITING,
    isOpen: false,
    isShort: false,
    wantsInput: false,
  });
  if (isPressed) _focus(ctx, ".ai-summary");
  _play(ctx, "hop");
  const { query, sources: results } = props;
  let typing;
  await _stream(props, ctx, "stream", { query, results }, (answer) => {
    if (answer.status === "writing") typing ??= _play(ctx, "typing");
    state.summary = answer;
  });
  (await typing)?.();
  if (state.summary.status === "failed" && props.hidesErrors)
    ctx.el.closest(".results-slot-panel")?.remove();
  if (state.summary.status === "done") _settle(ctx, _isIdle(ctx));
}

const _instructions = (query, sources) =>
  `You are a helpful assistant. The user searched for: ${JSON.stringify(query)}. Sources available, cite them by number like [1]:\n\n${sources
    .map(({ index, title, url }) => `[${index}] ${title}\n${url}`)
    .join(
      "\n\n",
    )}\n\nYou already gave a summary. Now the user wants to dive deeper. Answer follow-ups conversationally and concisely. Cite a source by its number in brackets, like [1], when you use it.`;

const _history = ({ query }, sources, { summary, turns }) => [
  { role: "system", content: _instructions(query, sources) },
  { role: "assistant", content: summary.text },
  ...turns.flatMap(({ question, answer }) => [
    { role: "user", content: question },
    ...(answer.status === "done"
      ? [{ role: "assistant", content: answer.text }]
      : []),
  ]),
];

export const ask = async (
  props,
  ctx,
  question,
  before = ctx.state.turns ?? [],
) => {
  const { state } = ctx;
  state.turns = [...before, { question, answer: WAITING }];
  const sources = sourcesIn(props, ctx);
  const body = {
    messages: _history(props, sources, state),
    sources: sources.map(({ index, url }) => ({ i: index, u: url })),
  };
  await _stream(props, ctx, "chat", body, (answer) => {
    state.turns = [...before, { question, answer }];
  });
};

export function onQuestionKey(props, ctx, event) {
  const { target: input, key, shiftKey, isComposing } = event;
  if (key !== "Enter" || shiftKey || isComposing) return;
  event.preventDefault();
  const question = input.value.trim();
  const last = ctx.state.turns?.at(-1);
  if (!question || (last && isBusy(last.answer))) return;
  input.value = "";
  fitInput(input);
  void ask(props, ctx, question);
}

export function fitInput(input) {
  input.style.height = "auto";
  input.style.height = `${input.scrollHeight}px`;
}
