import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseResults } from "./parse.js";

export { filters } from "./const/filters.js";

export const type = "images";

export default class OpenverseEngine {
  isClientExposed = false;
  name = "Openverse";
  bangShortcut = "openverse";

  _requestError(e, context) {
    if (e?.name === "SentinelBreach") return e;
    const timedOut = e?.name === "TimeoutError";
    const message = timedOut ? `${this.name} request timeout` : `${this.name} could not be reached`;
    const error = context?.engineError?.(timedOut ? "timeout" : "network", message, { engine: this.name }) ?? new Error(message);
    return Object.assign(error, { cause: e });
  }

  executeSearch = async (query, page = 1, _timeFilter, context) => {
    const doFetch = context?.fetch ?? fetch;
    const url = buildSearchUrl(query, page, context);

    const response = await doFetch(url, { headers: buildHeaders(context) }).catch((e) => {
      throw this._requestError(e, context);
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw this._requestError(e, context);
    });
    if (!Array.isArray(data?.results)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseResults(data, this.name);
  };
}
