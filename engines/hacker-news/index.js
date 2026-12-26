import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseHits } from "./parse.js";

export const type = "news";

export default class HackerNewsEngine {
  isClientExposed = false;
  name = "Hacker News";
  bangShortcut = "hn";

  _requestError(e, context) {
    if (e?.name === "SentinelBreach") return e;
    const timedOut = e?.name === "TimeoutError";
    const message = timedOut ? `${this.name} request timeout` : `${this.name} could not be reached`;
    const error = context?.engineError?.(timedOut ? "timeout" : "network", message, { engine: this.name }) ?? new Error(message);
    return Object.assign(error, { cause: e });
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    const doFetch = context?.fetch ?? fetch;
    const url = buildSearchUrl(query, page, timeFilter, context);

    const response = await doFetch(url, { headers: buildHeaders(context) }).catch((e) => {
      throw this._requestError(e, context);
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw this._requestError(e, context);
    });
    if (!Array.isArray(data?.hits)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseHits(data, this.name);
  }
}
