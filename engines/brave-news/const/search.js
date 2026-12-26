export const FALLBACK_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";

export const BASE_URL = "https://search.brave.com/news";

export const TIME_RANGE_MAP = { day: "pd", week: "pw", month: "pm", year: "py" };

export const THUMBNAIL_SELECTORS = [
  ".snippet-thumbnail-wrapper .thumbnail img",
  ".result-thumbnail-wrapper .thumbnail img",
  ".thumbnail img",
  "img.thumb",
];

export const SEARCH_ORIGIN = "https://search.brave.com";
export const GO_PATH_PREFIX = "/go/";
export const GO_TIMEOUT_MS = 5000;
export const GO_PAGE_MAX_BYTES = 65536;
export const GO_CONCURRENCY = 5;
export const GO_RATE_LIMITED = 429;
export const PLACEHOLDER_TLD = ".invalid";

export const RESULT_SELECTOR = "div[data-type='news']";
export const RESULTS_SECTION_SELECTOR = "#mixed-main";
