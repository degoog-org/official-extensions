export const WIKI_HEADERS = {
  "User-Agent": "degoog/1.0 (+https://github.com/degoog-org/degoog)",
  "Api-User-Agent": "degoog/1.0 (+https://github.com/degoog-org/degoog)",
};

export const LANG_RE = /^[a-z]{2,3}$/;

export const SPECIAL_WIKIS = new Set(["simple"]);

export const PAGE_SIZE = 15;

export const ERROR_CODE_RE = /^[a-z][a-z0-9_-]{0,63}$/i;

export const ERROR_TEXTS = [
  ["too-long", "the search is too long"],
  ["too-busy", "the search is too busy right now, try again later"],
];
