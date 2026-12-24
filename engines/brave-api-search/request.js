import { regions } from "./const/regions.js";
import {
  API_URL,
  FRESHNESS_MAP,
  LANG_ALIASES,
  MAX_OFFSET,
  PAGE_SIZE,
  REGIONAL_LANGS,
  SEARCH_LANGS,
} from "./const/search.js";

const _searchLang = (lang, region) => {
  const code = REGIONAL_LANGS[`${lang}-${region}`] ?? LANG_ALIASES[lang] ?? lang;
  return SEARCH_LANGS.includes(code) ? code : "";
};

export const buildSearchUrl = (query, page, timeFilter, safeSearch, context) => {
  const offset = Math.min(Math.max((page || 1) - 1, 0), MAX_OFFSET);
  const params = new URLSearchParams({
    q: query,
    count: String(PAGE_SIZE),
    offset: String(offset),
    safesearch: safeSearch,
  });

  const searchLang = _searchLang(context?.lang, context?.region);
  if (searchLang) params.set("search_lang", searchLang);

  if (timeFilter && timeFilter !== "any" && timeFilter !== "custom" && FRESHNESS_MAP[timeFilter]) {
    params.set("freshness", FRESHNESS_MAP[timeFilter]);
  }

  const region = context?.region;
  if (region && regions.includes(region)) params.set("country", region);

  return `${API_URL}?${params}`;
};

export const buildHeaders = (apiKey) => ({
  Accept: "application/json",
  "Accept-Encoding": "gzip",
  "X-Subscription-Token": apiKey,
});
