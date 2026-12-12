const _decodeUrl = (href) => {
  if (!href.startsWith("https://www.bing.com/ck/a?")) return href;
  try {
    const u = new URL(href).searchParams.get("u");
    if (!u || !u.startsWith("a1")) return href;
    const b64 = u.slice(2).replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - b64.length % 4) % 4);
    return atob(padded);
  } catch {
    return href;
  }
};

const RESULT_SELECTOR = 'li[class*="b_algo"]';

const _normalize = (s) =>
  (s || "")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const _breach = (context, status, message, name) =>
  context?.engineError?.(status, message, { engine: name }) ??
  Object.assign(new Error(message), { status });

export const assertUsableResultsPage = ($, query, context, name) => {
  if ($(RESULT_SELECTOR).length === 0) {
    throw _breach(context, "interstitial", `${name} returned no search results`, name);
  }
  const normTitle = _normalize($("title").first().text());
  const normQuery = _normalize(query);
  if (normTitle && normQuery && !normTitle.startsWith(normQuery)) {
    throw _breach(context, "interstitial", `${name} returned results for a different query`, name);
  }
};

const STOPWORDS = new Set([
  "with", "the", "for", "and", "of", "to", "in", "a", "an", "or",
  "at", "on", "by", "from", "how", "what", "why", "when", "where",
]);

export const assertResultsRelate = (results, query, context, name) => {
  const positiveQuery = query.replace(/(^|\s)-\S+/g, " ");
  const terms = [...new Set(
    _normalize(positiveQuery).split(" ").filter((t) => t.length >= 3 && !STOPWORDS.has(t)),
  )];
  if (!terms.length || !results.length) return;
  const seen = new Set(
    results.slice(0, 5).flatMap((r) => _normalize(`${r.title} ${r.snippet || ""}`).split(" ")),
  );
  if (!terms.some((t) => seen.has(t))) {
    throw _breach(context, "interstitial", `${name} returned results unrelated to the query`, name);
  }
};

export const parseResults = ($, name) => {
  const results = [];

  const items = $("li.b_algo").length > 0 ? $("li.b_algo") : $(RESULT_SELECTOR);
  items.each((_, el) => {
    const titleEl = $(el).find("h2 a").first();
    const snippetEl = $(el).find(".b_caption p").first();
    const title = titleEl.text().trim();
    const href = _decodeUrl(titleEl.attr("href") || "");
    const snippet = snippetEl.text().trim();
    if (title && href && href.startsWith("http")) {
      results.push({ title, url: href, snippet, source: name });
    }
  });

  return results;
};
