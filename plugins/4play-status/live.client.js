const RETRY_MS = 10_000;
const TICK_MS = 1000;
const JSON_TYPE = { "Content-Type": "application/json" };
const LOCKS = { 401: "admin", 403: "settings" };

const _ask = async (ctx, path, init = {}) => {
  const response = await fetch(ctx.routeUrl(path), {
    ...init,
    signal: ctx.signal,
  });
  const lock = LOCKS[response.status];
  ctx.state.lock = lock;
  if (lock) return null;
  const answer = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(answer?.error ?? `status ${response.status}`);
  return answer;
};

const _send = (ctx, path, body = {}) =>
  _ask(ctx, path, {
    method: "POST",
    headers: JSON_TYPE,
    body: JSON.stringify(body),
  });

const _tell = (state, isOk, text) => {
  state.note = { text, tone: isOk ? "success" : "danger" };
};

export const load = async (ctx) => {
  try {
    const data = await _ask(ctx, "status");
    if (data) ctx.state.data = data;
  } catch (err) {
    if (!ctx.signal.aborted)
      console.warn(`[4play-status] could not load the status: ${err.message}`);
  }
};

const _act = async (ctx, failed, work) => {
  const { state, t } = ctx;
  state.isBusy = true;
  try {
    await work();
  } catch (err) {
    _tell(state, false, t(failed, { reason: err.message }));
  } finally {
    state.isBusy = false;
  }
  if (!state.isLive) await load(ctx);
};

export const clear = (ctx, what) =>
  _act(ctx, "notes.clearFailed", async () => {
    const answer = await _send(ctx, "clear", what);
    if (answer)
      _tell(
        ctx.state,
        answer.ok,
        answer.message || ctx.t(answer.ok ? "notes.done" : "notes.unsure"),
      );
  });

export const test = (ctx) =>
  _act(ctx, "notes.testBroke", async () => {
    const { state, t } = ctx;
    state.note = { text: t("notes.testing") };
    const answer = await _send(ctx, "ping");
    if (answer)
      _tell(
        state,
        answer.ok,
        t(answer.ok ? "notes.reached" : "notes.notReached", answer),
      );
  });

export const follow = (ctx) => {
  const { state, routeUrl, signal } = ctx;
  let stream;
  let retry;

  const stop = () => {
    stream?.close();
    clearTimeout(retry);
    state.isLive = undefined;
  };

  const listen = () => {
    stream?.close();
    stream = new EventSource(routeUrl("stream"));
    stream.onopen = () => (state.isLive = true);
    stream.onmessage = ({ data }) => (state.data = JSON.parse(data));
    stream.addEventListener("renew", listen);
    stream.onerror = () => {
      stop();
      state.isLive = false;
      retry = setTimeout(start, RETRY_MS);
    };
  };

  const start = async () => {
    stop();
    if (document.hidden) return;
    await load(ctx);
    if (!signal.aborted && !document.hidden && !state.lock) listen();
  };

  const clock = setInterval(() => (state.now = Date.now()), TICK_MS);
  document.addEventListener("visibilitychange", start, { signal });
  signal.addEventListener("abort", () => {
    stop();
    clearInterval(clock);
  });
  return start;
};
