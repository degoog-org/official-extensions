import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseItems } from "./parse.js";

export { filters } from "./const/filters.js";

export const type = "images";

export default class NasaImagesEngine {
  isClientExposed = false;
  name = "NASA Images";
  bangShortcut = "nasa";

  _requestError(e, context) {
    if (e?.name === "SentinelBreach") return e;
    const timedOut = e?.name === "TimeoutError";
    const message = timedOut ? `${this.name} request timeout` : `${this.name} could not be reached`;
    const error = context?.engineError?.(timedOut ? "timeout" : "network", message, { engine: this.name }) ?? new Error(message);
    return Object.assign(error, { cause: e });
  }

  executeSearch = async (query, page = 1, _timeFilter, context) => {
    const doFetch = context?.fetch ?? fetch;

    const response = await doFetch(buildSearchUrl(query, page), {
      headers: buildHeaders(context),
    }).catch((e) => {
      throw this._requestError(e, context);
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw this._requestError(e, context);
    });
    if (!Array.isArray(data?.collection?.items)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseItems(data, this.name);
  };
}
