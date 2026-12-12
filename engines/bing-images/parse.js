const RESULT_SELECTOR = "a.iusc";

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

const STOPWORDS = new Set([
  "with", "the", "for", "and", "of", "to", "in", "a", "an", "or",
  "at", "on", "by", "from", "how", "what", "why", "when", "where",
]);

export const assertUsableResultsPage = ($, context, name) => {
  if ($(RESULT_SELECTOR).length === 0) {
    throw _breach(context, "interstitial", `${name} returned no image results`, name);
  }
};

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

  $(RESULT_SELECTOR).each((_, el) => {
    const meta = $(el).attr("m") || "";
    try {
      const data = JSON.parse(meta);
      if (data.murl && data.turl) {
        results.push({
          title: data.t || data.desc || "",
          url: data.purl || data.murl,
          snippet: data.desc || "",
          source: name,
          thumbnail: data.turl,
          imageUrl: data.murl,
        });
      }
    } catch { }
  });

  return results;
};
