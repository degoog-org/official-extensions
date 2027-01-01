import { createHash } from "node:crypto";
import { hostOf } from "./sources.ts";

export const MAX_SOURCES = 6;

export const buildSources = (results, signFaviconUrl) =>
  results.slice(0, MAX_SOURCES).map((r, i) => ({
    index: i + 1,
    title: r.title || "",
    url: r.url,
    snippet: r.snippet || "",
    host: hostOf(r.url),
    favicon: signFaviconUrl ? signFaviconUrl(r.url) : "",
  }));

export const buildUserPrompt = (query, sources) => {
  const block = sources
    .map(
      (s) =>
        `[${s.index}] ${s.title}${s.host ? ` (${s.host})` : ""}\n${s.snippet}`,
    )
    .join("\n\n");
  return `Query: ${query.trim()}\n\nSearch results:\n${block}`;
};

export const summaryCacheKey = (query, results) => {
  const fp = results
    .slice(0, MAX_SOURCES)
    .map((r) => `${r.url}\n${r.snippet}`)
    .join("\n\n");
  const hash = createHash("sha256").update(fp).digest("hex").slice(0, 24);
  return `${query.trim().toLowerCase()}|${hash}`;
};
