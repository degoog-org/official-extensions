import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseHits } from "./parse.js";

export const type = "news";

export default class HackerNewsEngine {
  isClientExposed = false;
  name = "Hacker News";
  bangShortcut = "hn";

  async executeSearch(query, page = 1, timeFilter, context) {
    const doFetch = context?.fetch ?? fetch;
    const url = buildSearchUrl(query, page, timeFilter, context);

    const response = await doFetch(url, { headers: buildHeaders(context) });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw e;
    });
    if (!Array.isArray(data?.hits)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseHits(data, this.name);
  }
}
