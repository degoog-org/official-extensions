const API = "/api/greader.php";
const READ = "user/-/state/com.google/read";
const ALL_FEEDS = "user/-/state/com.google/reading-list";
const FETCH_COUNT = 100;
const TIMEOUT_MS = 15_000;
const KEEP_MS = 5 * 60_000;
const SUMMARY_LENGTH = 500;
const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

const _session = {
  account: "",
  login: undefined,
  items: undefined,
  loadedAt: 0,
};

const _base = ({ settings }) =>
  settings.instanceUrl.trim().replace(/\/+$/, "") + API;

const _openSession = ({ settings }) => {
  const account = JSON.stringify(settings);
  if (_session.account !== account)
    Object.assign(_session, { account, login: undefined, items: undefined });
  return _session;
};

const _request = async (ctx, path, init = {}) => {
  const response = await ctx.fetch(_base(ctx) + path, {
    ...init,
    proxy: false,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status !== 401 && !response.ok)
    throw new Error(`FreshRSS answered ${response.status}`);
  return response;
};

const _form = (fields) => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: String(new URLSearchParams(fields)),
});

const _login = async (ctx) => {
  const { username, apiPassword } = ctx.settings;
  const response = await _request(
    ctx,
    "/accounts/ClientLogin",
    _form({ Email: username, Passwd: apiPassword }),
  );
  const token = (await response.text()).match(/^Auth=(.+)$/m)?.[1].trim();
  if (!token)
    throw new Error("FreshRSS refused the username or the API password");
  return token;
};

const _ask = async (ctx, path, init = {}, isRetry = false) => {
  const session = _openSession(ctx);
  const login = (session.login ??= _login(ctx));
  const token = await login.catch((err) => {
    session.login = undefined;
    throw err;
  });
  const headers = {
    ...init.headers,
    Authorization: `GoogleLogin auth=${token}`,
  };
  const response = await _request(ctx, `/reader/api/0/${path}`, {
    ...init,
    headers,
  });
  if (response.status !== 401) return response;
  session.login = undefined;
  if (isRetry) throw new Error("FreshRSS answered 401");
  return _ask(ctx, path, init, true);
};

const _plain = (html = "") =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (_, name) => ENTITIES[name.toLowerCase()] ?? " ")
    .trim();

export const readAddress = (written = "") =>
  written.replace(/&(amp|#0*38|#x0*26);/gi, "&");

const _image = ({ enclosure = [] }, html) =>
  enclosure.find(({ type, href }) => type?.startsWith("image/") && href)
    ?.href ??
  readAddress(html.match(/<img[^>]+src=["'](http[^"']+)["']/i)?.[1]);

export const shortAddress = (url) => {
  const { hostname, pathname } = new URL(url);
  return (hostname + pathname).replace(/\/$/, "");
};

const _toItem = (ctx) => (entry) => {
  const url = entry.canonical?.[0]?.href || entry.alternate?.[0]?.href || "";
  if (!URL.canParse(url) || !/^https?:/.test(url)) return [];
  const html = entry.summary?.content || entry.content?.content || "";
  const title = _plain(entry.title);
  const image = _image(entry, html);
  if (!title) return [];
  return [
    {
      id: entry.id ?? "",
      title,
      url,
      snippet: _plain(html).slice(0, SUMMARY_LENGTH),
      source: entry.origin?.title || shortAddress(url),
      thumbnail: image ? ctx.signProxyUrl(image) : "",
      favicon: ctx.signFaviconUrl(url),
      pubDate: entry.published
        ? new Date(entry.published * 1000).toISOString()
        : null,
    },
  ];
};

const _load = async (ctx) => {
  const { category, unreadOnly } = ctx.settings;
  const stream = category.trim()
    ? `user/-/label/${encodeURIComponent(category.trim())}`
    : ALL_FEEDS;
  const query = new URLSearchParams({
    output: "json",
    n: String(FETCH_COUNT),
    ...(unreadOnly && { xt: READ }),
  });
  const response = await _ask(ctx, `stream/contents/${stream}?${query}`);
  const { items = [] } = await response.json().catch(() => {
    throw new Error("FreshRSS did not answer with JSON");
  });
  return items.flatMap(_toItem(ctx));
};

export const getArticles = async (ctx) => {
  const session = _openSession(ctx);
  if (!session.items || Date.now() - session.loadedAt > KEEP_MS) {
    session.loadedAt = Date.now();
    session.items = _load(ctx).catch((err) => {
      session.items = undefined;
      throw err;
    });
  }
  return session.items;
};

export const markRead = async (id, ctx) => {
  const token = (await (await _ask(ctx, "token")).text()).trim();
  await _ask(ctx, "edit-tag", _form({ i: id, a: READ, T: token }));
  _openSession(ctx).items = undefined;
};
