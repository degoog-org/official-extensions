export const SEARCH_URL = "https://www.google.com/search";

export const TBS_MAP = { hour: "qdr:h", day: "qdr:d", week: "qdr:w", month: "qdr:m", year: "qdr:y" };

export const DURATION_RE = /^\d{1,3}:\d{2}$|^\d{1,3}:\d{2}:\d{2}$/;

export const MUTANT_SIGNATURES = [
  "/httpservice/retry/enablejs",
  'Please click <a href="/httpservice',
];

export const SORRY_SIGNATURES = [
  'id="captcha-form"',
  "unusual traffic from your computer network",
  "/sorry/index?continue=",
];

export const GOTO_PREFIX = "/goto?";
export const GOTO_ORIGIN = "https://www.google.com";
export const GOTO_TIMEOUT_MS = 5000;

export const SOFT_CAPTCHA_TITLE = "<title>Google</title>";
export const SOFT_CAPTCHA_EID_RE = /var eid ?= ?'([^']*)'/;
export const SOFT_CAPTCHA_WAIT_MS = 10000;

export const GOTO_PATH = "/goto";
export const GOTO_PAGE_MAX_BYTES = 8192;
export const GOTO_HOLD_MAX_BYTES = 65536;
export const GOTO_HOLD_MAX_DELAY_MS = 10000;
export const GOTO_HOLD_MAX_HOPS = 2;
export const GOTO_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.5",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
};

export const SERP_READY_SELECTOR = "a h3, #botstuff, #captcha-form";
export const SERP_SORRY_PATH = "/sorry/";
