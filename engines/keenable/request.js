import { API_URL, FRESHNESS_MAP, MAX_RESULTS, PAGE_SIZE } from "./const/search.js";

const _ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const _ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T/;

const _formatPublishedBound = (value) => {
  if (value == null || value === "") return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  if (_ISO_DATE_RE.test(trimmed) || _ISO_TIMESTAMP_RE.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return trimmed.includes("T") ? d.toISOString() : d.toISOString().slice(0, 10);
};

export const buildRequestBody = (query, page, timeFilter, context) => {
  const safePage = Math.max(page || 1, 1);
  const maxResults = Math.min(safePage * PAGE_SIZE, MAX_RESULTS);
  const body = {
    query,
    max_results: maxResults,
  };

  if (timeFilter && timeFilter !== "any" && timeFilter !== "custom" && FRESHNESS_MAP[timeFilter]) {
    body.published_after = FRESHNESS_MAP[timeFilter];
  } else if (timeFilter === "custom" && context) {
    const publishedAfter = _formatPublishedBound(context.dateFrom);
    const publishedBefore = _formatPublishedBound(context.dateTo);
    if (publishedAfter) body.published_after = publishedAfter;
    if (publishedBefore) body.published_before = publishedBefore;
  }

  return body;
};

export const buildHeaders = (apiKey) => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  Authorization: `Bearer ${apiKey}`,
});

export { API_URL };
