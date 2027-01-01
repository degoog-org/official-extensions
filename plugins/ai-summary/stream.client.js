export const WAITING = {
  status: "waiting",
  text: "",
  html: "",
  thoughts: "",
  step: null,
  results: [],
  usesTools: false,
};

export const isBusy = ({ status }) =>
  status === "waiting" || status === "writing";

const STEPS = ["tool-search", "tool-read", "tool-other"];

export const stepLine = (step, t) =>
  STEPS.includes(step?.key) ? t(step.key, { detail: step.detail ?? "" }) : "";

const _fail = (answer, problem) => ({
  ...answer,
  status: "failed",
  step: null,
  text: "",
  html: "",
  thoughts: "",
  problem,
});

const _think = (answer, text) =>
  answer.status === "waiting"
    ? { ...answer, thoughts: answer.thoughts + text }
    : answer;

const NEXT = {
  delta: (answer, { text = "" }) => ({
    ...answer,
    status: "writing",
    thoughts: "",
    text: answer.text + text,
  }),
  thinking: (answer, { text = "" }) => _think(answer, text),
  tool: (answer, step, t) => {
    const line = stepLine(step, t);
    return {
      ..._think(answer, line && answer.thoughts ? `\n${line}` : line),
      step,
    };
  },
  tool_result: (answer, result) => ({
    ...answer,
    step: null,
    results: [...answer.results, result],
  }),
  discard: (answer) =>
    answer.status === "writing"
      ? { ...answer, status: "waiting", text: "", html: "", thoughts: "" }
      : answer,
  done: (answer, { tools }, t) =>
    answer.text.trim()
      ? {
          ...answer,
          status: "done",
          step: null,
          thoughts: "",
          usesTools: Boolean(tools),
        }
      : _fail(answer, t("no-response")),
  error: (answer, { message }, t) =>
    _fail(answer, message || t("request-failed")),
};

const _parse = (data) => {
  try {
    return JSON.parse(data);
  } catch {
    return {};
  }
};

const _readEvent = (block) => {
  const lines = block.split(/\r?\n/);
  const valueOf = (name) =>
    lines
      .filter((line) => line.startsWith(name))
      .map((line) => line.slice(name.length).replace(/^ /, ""))
      .join("\n");
  return { name: valueOf("event:"), data: _parse(valueOf("data:")) };
};

const _eventsOf = async function* (body) {
  let rest = "";
  for await (const text of _texts(body)) {
    const blocks = (rest + text).split(/\r?\n\r?\n/);
    rest = blocks.pop();
    yield* blocks.map(_readEvent);
  }
};

const _texts = async function* (body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
  }
};

export const streamAnswer = async ({
  url,
  body,
  signal,
  t,
  onChange,
  onSources,
}) => {
  let answer = WAITING;
  let frame = 0;
  const paint = () => {
    frame = 0;
    onChange(answer);
  };
  const settle = (next) => {
    cancelAnimationFrame(frame);
    answer = next;
    if (!signal.aborted) paint();
  };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) throw new Error(`${response.status}`);
    for await (const { name, data } of _eventsOf(response.body)) {
      if (data.sources) onSources(data.sources);
      answer = NEXT[name]?.(answer, data, t) ?? answer;
      if (!isBusy(answer)) break;
      frame ||= requestAnimationFrame(paint);
    }
    settle(isBusy(answer) ? _fail(answer, t("request-failed")) : answer);
  } catch {
    settle(_fail(answer, t("request-failed")));
  }
};
