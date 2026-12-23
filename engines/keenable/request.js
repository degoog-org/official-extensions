import { API_URL, FRESHNESS_MAP, MAX_RESULTS, PAGE_SIZE } from "./const/search.js";

export const buildRequestBody = (query, page, timeFilter) => {
  const safePage = Math.max(page || 1, 1);
  const maxResults = Math.min(safePage * PAGE_SIZE, MAX_RESULTS);
  const body = {
    query,
    max_results: maxResults,
  };

  if (timeFilter && timeFilter !== "any" && timeFilter !== "custom" && FRESHNESS_MAP[timeFilter]) {
    body.published_after = FRESHNESS_MAP[timeFilter];
  }

  return body;
};

export const buildHeaders = (apiKey) => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  Authorization: `Bearer ${apiKey}`,
});

export { API_URL };
