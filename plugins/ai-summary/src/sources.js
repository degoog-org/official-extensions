const WEB_URL_RE = /^https?:\/\//i;

export const isWebUrl = (url) => typeof url === "string" && WEB_URL_RE.test(url);

export const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export const citedSource = (index, url, title = "", snippet = "") =>
  isWebUrl(url) && Number.isInteger(index) && index > 0
    ? { i: index, u: url, t: String(title || ""), h: hostOf(url), s: String(snippet || ""), f: "" }
    : null;
