const DAY_MS = 24 * 60 * 60 * 1000;
const CONTROL_MS = 60 * 1000;
const ACK_WAIT_MS = 10_000;
const ACK_POLL_MS = 250;
const TEST_ADDRESS = "https://www.iana.org/help/example-domains";

const _sharedCache = (ctx, name, ttl) =>
  ctx.useCache(`transport:${name}`, ttl, { shared: true });

const _list = (value) => (Array.isArray(value) ? value : []);

const _foundNames = async (ctx) =>
  _list(await _sharedCache(ctx, "4play:discovery", DAY_MS).get("names")).filter(
    (name) => typeof name === "string",
  );

const _withProxy = async (session, { proxies }) => {
  if (session.route?.kind !== "core") return session;
  const { egress, ...route } = session.route;
  const scouted =
    URL.canParse(session.origin) &&
    (await proxies.scout(egress, new URL(session.origin).hostname));
  return { ...session, route: { ...route, ...scouted } };
};

const _withProxies = (sessions, ctx) =>
  Promise.all(_list(sessions).map((session) => _withProxy(session, ctx)));

const _readStatus = async (name, ctx) => {
  const status = name
    ? await _sharedCache(ctx, `${name}:status`, DAY_MS).get("current")
    : null;
  if (!status) return null;
  return {
    ...status,
    sessions: await _withProxies(status.sessions, ctx),
    taggedAlong: await _withProxies(status.taggedAlong, ctx),
  };
};

const _awaitAck = async (control, id) => {
  const deadline = Date.now() + ACK_WAIT_MS;
  while (Date.now() < deadline) {
    const result = await control.get("result");
    if (result?.id === id) return result;
    await Bun.sleep(ACK_POLL_MS);
  }
  return null;
};

export const pickTransport = async (ctx) =>
  ctx.settings.transportName.trim() || (await _foundNames(ctx))[0] || null;

export const transportOptions = async (ctx) => {
  const names = await _foundNames(ctx);
  return {
    options: names.map((name) => ({ value: name })),
    value: ctx.settings.transportName.trim() || names[0] || "",
    notice: names.length ? undefined : ctx.t("hints.noOptions"),
  };
};

export const snapshot = async (ctx) => {
  const transport = await pickTransport(ctx);
  const status = await _readStatus(transport, ctx);
  return {
    ok: true,
    transport,
    status,
    candidates: await _foundNames(ctx),
    firefoxUrl: ctx.settings.firefoxUrl.trim(),
    proxies: await ctx.proxies.lineup(),
    hint: status
      ? null
      : ctx.t(transport ? "hints.noStatus" : "hints.noTransport"),
  };
};

export const testTransport = async (transport, ctx) => {
  try {
    const response = await ctx.fetch(TEST_ADDRESS, { transport });
    await response.body?.cancel();
    return {
      ok: response.ok,
      transport,
      message: response.ok
        ? `OK (${response.status})`
        : `HTTP ${response.status}`,
    };
  } catch (err) {
    console.warn(
      `[4play-status] the test through ${transport} failed: ${err.message}`,
    );
    return {
      ok: false,
      transport,
      message: (ctx.authenticated && err.reason) || err.message,
    };
  }
};

export const clear = async (transport, what, ctx) => {
  const control = _sharedCache(ctx, `${transport}:control`, CONTROL_MS);
  const id = crypto.randomUUID();
  await control.set("request", { id, ...what });
  const ack = await _awaitAck(control, id);
  return ack
    ? { ok: ack.ok === true, transport, message: ack.message || null }
    : { ok: false, pending: true, transport, message: ctx.t("hints.noAnswer") };
};
