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

const _normalize = (s) =>
  (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");

// Bing answers suspected bots with a challenge/interstitial page (HTTP 200,
// correct <title>, but no result elements) and occasionally with a degraded
// page whose results belong to a different, trending query. Both must be
// rejected here: returning [] (or another query's results) would be cached
// by degoog core as a successful run for up to 12 hours.
export const assertUsableResultsPage = ($, query, context, name) => {
  const fail = (status, message) => {
    throw context?.engineError?.(status, message, { engine: name }) ??
      Object.assign(new Error(message), { status });
  };
  if ($("li.b_algo").length === 0) {
    fail("captcha", `${name} returned a challenge page (no search results)`);
  }
  const title = $("title").first().text().trim();
  const normTitle = _normalize(title);
  const normQuery = _normalize(query);
  if (title && normQuery && !normTitle.startsWith(normQuery)) {
    fail("interstitial", `${name} returned results for a different query ("${title}")`);
  }
};

const STOPWORDS = new Set([
  "with", "the", "for", "and", "of", "to", "in", "a", "an", "or",
  "at", "on", "by", "from", "how", "what", "why", "when", "where",
]);

// Degraded Bing pages keep the requested query in <title> but fill the
// result list with unrelated trending content. Catch that with a
// conservative relevance check: if none of the top results shares a single
// significant query term, the page is not answering this query.
export const assertResultsRelate = (results, query, context, name) => {
  // Minus-prefixed operands exclude terms on Bing, so they must not count
  // as terms the results need to contain.
  const positiveQuery = query.replace(/(^|\s)-\S+/g, " ");
  const terms = [...new Set(
    _normalize(positiveQuery).split(" ").filter((t) => t.length >= 3 && !STOPWORDS.has(t)),
  )];
  if (!terms.length || !results.length) return;
  const seen = new Set(
    results.slice(0, 5).flatMap((r) => _normalize(`${r.title} ${r.snippet || ""}`).split(" ")),
  );
  if (!terms.some((t) => seen.has(t))) {
    const message = `${name} returned results unrelated to the query ("${query}")`;
    throw context?.engineError?.("interstitial", message, { engine: name }) ??
      Object.assign(new Error(message), { status: "interstitial" });
  }
};

export const parseResults = ($, name) => {
  const results = [];

  const items = $("li.b_algo").length > 0 ? $("li.b_algo") : $('li[class*="b_algo"]');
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
