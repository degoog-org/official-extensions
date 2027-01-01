// The Dynacat API serializes no reusable data for these types: the payload is
// empty, config-derived, an opaque blob, or transient client state.
export const EXCLUDED_TYPES = new Set([
  "search",
  "bookmarks",
  "to-do",
  "clock",
  "calendar",
  "calendar-legacy",
  "html",
  "iframe",
  "stopwatch",
  "split-column",
  "group",
  "custom-api",
  "dynawidgets",
  "extension",
  "torrenting",
  "speedtest",
  "playing",
  "latest-media",
]);

const SMALL_TYPES = new Set([
  "weather",
  "server-stats",
  "monitor",
  "markets",
  "stocks",
  "dns-stats",
]);

export const WEATHER_BAR_MIN_PCT = 18;

export const cardSize = (type) => (SMALL_TYPES.has(type) ? "small" : "large");

export const num = (value, digits = 0) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};

export const clampPct = (value) =>
  Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

export const duration = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
};

export const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return String(url || "");
  }
};

export const toneFor = (pct) => {
  if (pct >= 90) return "bad";
  if (pct >= 70) return "warn";
  return "ok";
};

// Widget links come from whatever Dynacat aggregates, so a poisoned feed entry
// could otherwise land a javascript: URL in the href.
export const safeHref = (url) => {
  try {
    const { protocol } = new URL(url, "http://dynacat.invalid");
    return protocol === "http:" || protocol === "https:" ? url : "";
  } catch {
    return "";
  }
};

export const containerTone = (stateIcon) => {
  if (stateIcon === "ok") return "ok";
  if (stateIcon === "pending") return "warn";
  return "bad";
};

export const isScalar = (value) =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean";
