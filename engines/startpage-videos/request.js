import { DEFAULT_LANGUAGE, LANGUAGE_NAMES, REGION_LANGUAGE } from "./const/languages.js";
import { REGION_PREFERENCES } from "./const/regions.js";
import { BASE_URL, CATEGORY, FALLBACK_UA, SAFE_MAP, TIME_MAP } from "./const/serp.js";

const ALL_REGIONS = "all";

const _homeRegion = (lang) => {
  if (!lang || lang === "en") return ALL_REGIONS;
  const code = Object.hasOwn(REGION_LANGUAGE, lang) ? REGION_LANGUAGE[lang] : lang;
  const home = REGION_PREFERENCES[`${code}-${code.toUpperCase()}`];
  if (home) return home;
  const first = Object.entries(REGION_PREFERENCES).find(([locale]) => locale.startsWith(`${code}-`));
  return first ? first[1] : ALL_REGIONS;
};

export const regionPreference = (context) => {
  const region = context?.region;
  if (!region) return _homeRegion(context?.lang);
  const exact = REGION_PREFERENCES[`${context?.lang || "en"}-${region}`];
  if (exact) return exact;
  const fallback = Object.entries(REGION_PREFERENCES).find(([locale]) =>
    locale.endsWith(`-${region}`),
  );
  return fallback ? fallback[1] : ALL_REGIONS;
};

const _searchLanguage = (context) => {
  const lang = context?.lang;
  const key = [`${lang}-${context?.region}`, lang].find((k) => Object.hasOwn(LANGUAGE_NAMES, k));
  return key ? LANGUAGE_NAMES[key] : DEFAULT_LANGUAGE;
};

const _safeValue = (safeSearch) =>
  Object.hasOwn(SAFE_MAP, safeSearch) ? SAFE_MAP[safeSearch] : SAFE_MAP.moderate;

const _buildPrefs = (safeSearch, context) => {
  return [
    `date_timeEEEworld`,
    `disable_family_filterEEE${_safeValue(safeSearch)}`,
    `disable_open_in_new_windowEEE0`,
    `enable_post_methodEEE1`,
    `enable_proxy_safety_suggestEEE0`,
    `enable_stay_controlEEE0`,
    `instant_answersEEE1`,
    `lang_homepageEEEs%2Fdevice%2Fen`,
    `languageEEE${_searchLanguage(context)}`,
    `language_uiEEEenglish`,
    `num_of_resultsEEE20`,
    `search_results_regionEEE${regionPreference(context)}`,
    `suggestionsEEE1`,
    `wt_unitEEEcelsius`,
  ].join("N1N");
};

export const baseHeaders = (context, safeSearch) => ({
  "User-Agent": context?.userAgent?.() ?? FALLBACK_UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.5",
  "Accept-Encoding": "gzip, deflate, br",
  DNT: "1",
  Connection: "keep-alive",
  Cookie: `preferences=${_buildPrefs(safeSearch, context)}`,
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
});

export const postHeaders = (context, safeSearch) => ({
  ...baseHeaders(context, safeSearch),
  "Content-Type": "application/x-www-form-urlencoded",
  Referer: `${BASE_URL}/`,
  "Sec-Fetch-Site": "same-origin",
});

export const buildNextPageBody = (query, page, searchSc, safeSearch, context) => {
  const body = new URLSearchParams({
    query,
    cat: CATEGORY,
    t: "device",
    sc: searchSc,
    segment: "organic",
    abd: "0",
    abe: "0",
    qsr: regionPreference(context),
    page: String(page),
  });
  body.set("qadf", _safeValue(safeSearch));
  return body;
};

export const buildFirstPageParams = (query, timeFilter, safeSearch, context) => {
  const params = new URLSearchParams({ query, cat: CATEGORY, pl: "opensearch" });
  params.set("qadf", _safeValue(safeSearch));
  if (context?.lang) params.set("language", _searchLanguage(context));
  if (timeFilter && timeFilter !== "any" && timeFilter !== "custom" && TIME_MAP[timeFilter]) {
    params.set("with_date", TIME_MAP[timeFilter]);
  }
  return params;
};
