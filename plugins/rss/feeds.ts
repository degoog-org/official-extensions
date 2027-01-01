import { load } from "cheerio";
import { mixed } from "./mixed.client.js";

const TIMEOUT_MS = 10_000;
const KEEP_MS = 5 * 60_000;
const KEEP_FAILED_MS = 60_000;
const AT_ONCE = 5;
const MAX_FEEDS = 20;
const MAX_ITEMS = 50;
const SNIPPET_LENGTH = 500;
const TITLE_LENGTH = 200;
const PICTURE_FILE = /\.(jpe?g|png|webp|gif)/i;
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; degoog/1.0; +https://github.com/degoog)",
  Accept: "application/rss+xml, application/xml, text/xml",
};

export const DEFAULT_FEEDS = [
  "https://news.ycombinator.com/rss",
  "https://techcrunch.com/feed/",
  "https://feeds.arstechnica.com/arstechnica/index",
  "https://www.wired.com/feed/rss",
  "https://feeds.bbci.co.uk/news/technology/rss.xml",
  "https://www.theverge.com/rss/index.xml",
  "https://www.engadget.com/rss.xml",
  "https://www.cnet.com/rss/news/",
  "https://www.zdnet.com/news/rss.xml",
  "https://gizmodo.com/rss",
  "https://www.technologyreview.com/feed/",
  "https://readwrite.com/feed/",
  "https://venturebeat.com/feed/",
  "https://thenextweb.com/feed/",
];

const _kept = new Map();

const _asList = (text) => {
  try {
    return [JSON.parse(text)].flat();
  } catch {
    return text.split("\n").map((line) => line.trim());
  }
};

const _isWeb = (url) =>
  typeof url === "string" && /^https?:/.test(url) && URL.canParse(url);

export const feedsOf = ({ settings }) => {
  const own = settings.urls.flatMap(_asList).filter(_isWeb);
  return (own.length ? own : DEFAULT_FEEDS).slice(0, MAX_FEEDS);
};

const _firstText = ($entry, names) => {
  for (const name of names) {
    const text = $entry.find(name).first().text().trim();
    if (text) return text;
  }
  return "";
};

const _widest = (pictures) =>
  pictures.toSorted(
    (a, b) =>
      (Number.parseInt(b.width, 10) || 0) - (Number.parseInt(a.width, 10) || 0),
  )[0]?.url;

const _picture = ($entry) => {
  const attributes = (name) =>
    $entry
      .find(name)
      .get()
      .map(({ attribs }) => attribs);
  const media = attributes("media\\:content").filter(
    ({ medium, url = "" }) => medium === "image" || PICTURE_FILE.test(url),
  );
  const enclosed = attributes("enclosure").find(({ type = "" }) =>
    type.startsWith("image/"),
  );
  const $inText = load(
    _firstText($entry, ["content\\:encoded", "description", "content"]),
  );
  return [
    _widest(media),
    attributes("media\\:thumbnail")[0]?.url,
    enclosed?.url,
    $inText('img[src^="http"]').attr("src"),
    $inText('video[poster^="http"]').attr("poster"),
  ].find((url) => url?.startsWith("http"));
};

const _plain = (html) => load(html, null, false).text().trim();

const _date = (text) => {
  const date = new Date(text || NaN);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const _read = (xml, feed) => {
  const $ = load(xml, { xmlMode: true });
  const source = [$("channel > title"), $("feed > title")]
    .map(($title) => $title.first().text().trim())
    .find(Boolean);
  const entries = $("channel > item, feed > entry")
    .get()
    .flatMap((entry) => {
      const $entry = $(entry);
      const title =
        _firstText($entry, ["title"]) ||
        _firstText($entry, ["content"]).slice(0, TITLE_LENGTH);
      const $link = $entry.find("link").first();
      const url = $link.attr("href") || $link.text().trim();
      if (!title || !_isWeb(url)) return [];
      return [
        {
          title,
          url,
          snippet: _plain(
            _firstText($entry, ["description", "summary", "content"]),
          ).slice(0, SNIPPET_LENGTH),
          source: source || new URL(feed).hostname,
          thumbnail: _picture($entry),
          pubDate: _date(
            _firstText($entry, ["pubDate", "published", "updated"]),
          ),
        },
      ];
    });
  return entries.slice(0, MAX_ITEMS);
};

const _fetchFeed = async (feed, ctx) => {
  const response = await ctx.fetch(feed, {
    headers: HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The feed answered ${response.status}`);
  return _read(await response.text(), feed).map((item) => ({
    ...item,
    thumbnail: item.thumbnail ? ctx.signProxyUrl(item.thumbnail) : "",
    favicon: ctx.signFaviconUrl(item.url),
  }));
};

function _forgetOld() {
  for (const [feed, { until }] of _kept) {
    if (until < Date.now()) _kept.delete(feed);
  }
}

export const readFeed = (number, ctx) => {
  const feed = feedsOf(ctx)[number];
  if (!feed) return [];
  _forgetOld();
  const kept = _kept.get(feed);
  if (kept) return kept.items;
  const entry = { until: Date.now() + KEEP_MS };
  entry.items = _fetchFeed(feed, ctx).catch((err) => {
    entry.until = Date.now() + KEEP_FAILED_MS;
    console.warn(`rss: feed ${number + 1} in the list could not be read`, err);
    return [];
  });
  _kept.set(feed, entry);
  return entry.items;
};

export const readAll = async (ctx) => {
  const waiting = feedsOf(ctx).keys();
  const found = [];
  const readNext = async () => {
    for (const number of waiting) found[number] = await readFeed(number, ctx);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, readNext));
  return mixed(found.flat());
};
