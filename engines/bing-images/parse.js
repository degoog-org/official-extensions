const _normalize = (s) =>
  (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");

const STOPWORDS = new Set([
  "with", "the", "for", "and", "of", "to", "in", "a", "an", "or",
  "at", "on", "by", "from", "how", "what", "why", "when", "where",
]);

// See engines/bing: degraded pages can contain results unrelated to the
// query. Reject when the top results share no significant query term.
export const assertResultsRelate = (results, query, context, name) => {
  const terms = [...new Set(
    _normalize(query).split(" ").filter((t) => t.length >= 3 && !STOPWORDS.has(t)),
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

  $("a.iusc").each((_, el) => {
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
