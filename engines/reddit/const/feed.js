export const ID = "reddit-engine";
export const ORIGIN = "https://www.reddit.com";
export const SEARCH_PATH = "/svc/shreddit/search/";
export const COOKIE_NAME = "reddit_session";
export const PAGES_PER_RUN = 3;
export const DAY_MS = 86_400_000;
export const EXPIRY_WARN_DAYS = 14;
export const FALLBACK_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:134.0) Gecko/20100101 Firefox/134.0";
export const TIME_FILTERS = ["hour", "day", "week", "month", "year"];
export const SORTS = ["hot", "relevance", "new", "top", "comments"];
export const SORT_LABELS = {
  hot: "Hot",
  relevance: "Relevance",
  new: "New",
  top: "Top",
  comments: "Most comments",
};
