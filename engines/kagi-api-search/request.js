import { TIME_WINDOWS_MS } from "./const/api.js";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const _isoDate = (date) => date.toISOString().slice(0, 10);

const _validDate = (value) => (typeof value === "string" && ISO_DATE.test(value) ? value : "");

const _customRange = (context) => {
  const after = _validDate(context?.dateFrom);
  const before = _validDate(context?.dateTo);
  if (after && before && after > before) return { after: "", before: "" };
  return { after, before };
};

const _dateRange = (timeFilter, context) => {
  if (timeFilter === "custom") return _customRange(context);
  const windowMs = TIME_WINDOWS_MS[timeFilter];
  if (!windowMs) return { after: "", before: "" };
  return { after: _isoDate(new Date(Date.now() - windowMs)), before: "" };
};

export const buildBody = (query, page, timeFilter, options, context) => {
  const filters = { safe_search: options.safeSearch };

  if (context?.region) filters.region = context.region.toLowerCase();

  const { after, before } = _dateRange(timeFilter, context);
  if (after) filters.after = after;
  if (before) filters.before = before;

  const body = {
    query,
    workflow: "search",
    page: Math.max(page || 1, 1),
    filters,
  };
  if (options.lensId) body.lens_id = options.lensId;

  return JSON.stringify(body);
};

export const buildHeaders = (apiKey) => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  Authorization: `Bearer ${apiKey}`,
});
