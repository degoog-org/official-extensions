export const API_URL = "https://api.search.brave.com/res/v1/web/search";

export const PAGE_SIZE = 20;

export const MAX_OFFSET = 9;

export const FRESHNESS_MAP = { hour: "pd", day: "pd", week: "pw", month: "pm", year: "py" };

export const SEARCH_LANGS = [
  "ar", "eu", "bn", "bg", "ca", "zh-hans", "zh-hant", "hr", "cs", "da", "nl", "en", "en-gb",
  "et", "fi", "fr", "gl", "de", "el", "gu", "he", "hi", "hu", "is", "it", "ja", "jp", "kn",
  "ko", "lv", "lt", "ms", "ml", "mr", "nb", "pl", "pt-br", "pt-pt", "pa", "ro", "ru", "sr",
  "sk", "sl", "es", "sv", "ta", "te", "th", "tr", "uk", "vi",
];

export const LANG_ALIASES = { no: "nb", pt: "pt-br", zh: "zh-hans" };

export const REGIONAL_LANGS = { "pt-PT": "pt-pt", "zh-HK": "zh-hant", "zh-TW": "zh-hant" };
