import { isRelated } from "./relate.js";

const RESULT_SELECTOR = "a.iusc";

const _breach = (context, status, message, name) =>
  context?.engineError?.(status, message, { engine: name }) ??
  Object.assign(new Error(message), { status });

export const assertUsableResultsPage = ($, context, name) => {
  if ($(RESULT_SELECTOR).length === 0) {
    throw _breach(context, "interstitial", `${name} returned no image results`, name);
  }
};

export const assertResultsRelate = (results, query, context, name) => {
  if (!isRelated(results, query)) {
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
