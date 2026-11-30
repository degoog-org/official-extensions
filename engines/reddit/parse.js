import { ORIGIN } from "./const/feed.js";
import { translate } from "./translate.js";

const _decodeEntities = (str) =>
  str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const _text = (html) =>
  _decodeEntities(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

const _attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? _decodeEntities(m[1]) : "";
};

const _postMeta = (html) => {
  const meta = new Map();
  for (const m of html.matchAll(/data-faceplate-tracking-context="([^"]+)"/g)) {
    let data;
    try {
      data = JSON.parse(_decodeEntities(m[1]));
    } catch {
      continue;
    }
    const id = data?.post?.id;
    if (!id) continue;
    const prev = meta.get(id) ?? { nsfw: false, snippet: "" };
    meta.set(id, {
      nsfw: prev.nsfw || data.post.nsfw === true,
      snippet: prev.snippet || data.search?.snippet || "",
    });
  }
  return meta;
};

const _isoDate = (ts) => {
  const date = new Date(ts.replace(/\.(\d{3})\d*/, ".$1").replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const _counts = (unit) => {
  const row = unit.match(/data-testid="search-counter-row"[\s\S]*?<\/div>/);
  if (!row) return [];
  return [...row[0].matchAll(/<faceplate-number[^>]*\snumber="(\d+)"/g)].map((m) => Number(m[1]));
};

export const nextCursor = (html) => {
  const m = html.match(/<faceplate-partial[^>]*\ssrc="(\/svc\/shreddit\/search\/\?[^"]*cursor=[^"]*)"/);
  if (!m) return "";
  return new URLSearchParams(_decodeEntities(m[1]).split("?")[1]).get("cursor") ?? "";
};

export const parsePosts = (html, { source, includeNsfw, t }) => {
  const meta = _postMeta(html);
  const results = [];

  for (const unit of html.split('data-testid="search-post-unit"').slice(1)) {
    const anchor = unit.match(/<a\s[^>]*data-testid="post-title-text"[^>]*>([\s\S]*?)<\/a>/);
    if (!anchor) continue;

    const tag = anchor[0].slice(0, anchor[0].indexOf(">") + 1);
    const href = _attr(tag, "href");
    const id = _attr(tag, "id").replace(/^search-post-title-/, "");
    const title = _text(anchor[1]);
    if (!href || !title) continue;

    const info = meta.get(id) ?? { nsfw: false, snippet: "" };
    if (info.nsfw && !includeNsfw) continue;

    const subreddit = href.split("/")[2] ?? "";
    const [votes, comments] = _counts(unit);
    const parts = [`r/${subreddit}`];
    if (Number.isFinite(votes)) parts.push(translate(t, "result.votes", "{n} votes", { n: votes }));
    if (Number.isFinite(comments)) parts.push(translate(t, "result.comments", "{n} comments", { n: comments }));

    const ts = unit.match(/<faceplate-timeago[^>]*\sts="([^"]+)"/);
    const publishedAt = ts ? _isoDate(ts[1]) : undefined;

    results.push({
      title,
      url: new URL(href, ORIGIN).toString(),
      snippet: [parts.join(" · "), info.snippet].filter(Boolean).join(" · "),
      source,
      ...(publishedAt ? { publishedAt } : {}),
    });
  }

  return results;
};
