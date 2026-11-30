import { COOKIE_NAME, FALLBACK_UA, ORIGIN, SEARCH_PATH, TIME_FILTERS } from "./const/feed.js";

export const buildUrl = (query, sortBy, timeFilter, cursor) => {
  const params = new URLSearchParams({ q: query, type: "posts", sort: sortBy });
  if (TIME_FILTERS.includes(timeFilter)) params.set("t", timeFilter);
  if (cursor) params.set("cursor", cursor);
  return `${ORIGIN}${SEARCH_PATH}?${params.toString()}`;
};

export const buildHeaders = (context, cookie) => ({
  "User-Agent": context?.userAgent?.() ?? FALLBACK_UA,
  "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
  "Accept-Language": context?.buildAcceptLanguage?.() || "en-US,en;q=0.9",
  "Cookie": `${COOKIE_NAME}=${cookie}`,
});
