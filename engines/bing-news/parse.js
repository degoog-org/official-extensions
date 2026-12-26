const CARD_SELECTOR = ".news-card";
const NO_RESULTS_SELECTOR = ".no-result-message";

const _breach = (context, status, message, name) =>
  context?.engineError?.(status, message, { engine: name }) ??
  Object.assign(new Error(message), { status });

export const parseResults = ($, name, context) => {
  const results = [];

  const $cards = $(CARD_SELECTOR);
  $cards.each((_, el) => {
    const $el = $(el);
    const href =
      $el.attr("url") || $el.attr("data-url") ||
      $el.find("a[href^='http']").first().attr("href") || "";
    if (!href || !href.startsWith("http")) return;

    const title = $el.find(".title").text().trim() || $el.find("a.title").text().trim();
    const snippet = $el.find(".snippet").text().trim();
    const thumbnail = context?.extractImageUrl?.($el, "https://www.bing.com", [".image img", ".imagelink img"]) ?? "";

    if (title) {
      results.push({
        title, url: href, snippet, source: name,
        ...(thumbnail ? { thumbnail } : {}),
      });
    }
  });

  if (results.length === 0 && ($cards.length > 0 || $(NO_RESULTS_SELECTOR).length === 0)) {
    throw _breach(context, "parse_error", `${name} returned a page without readable news results`, name);
  }
  return results;
};
