import { SETTINGS_SCHEMA } from "./settings.js";
import { DEFAULT_INSTANCE } from "./const/api.js";
import { buildRequestInit, buildSearchUrl, normalizeInstance } from "./request.js";
import { parseSearch } from "./parse.js";

export default class LemmyEngine {
  isClientExposed = false;
  name = "Lemmy";
  bangShortcut = "lemmy";
  settingsSchema = SETTINGS_SCHEMA;
  searchType = "All";

  configure(settings) {
    this.instanceUrl = normalizeInstance(settings.instanceUrl);
    this.searchType = settings.searchType || "All";
    this.sort = settings.sort || "New";
    this.showNSFW = settings.showNSFW || false;
  }

  _requestError(e, context) {
    if (e?.name === "SentinelBreach") return e;
    const timedOut = e?.name === "TimeoutError";
    const message = timedOut ? `${this.name} request timeout` : `${this.name} could not be reached`;
    const error = context?.engineError?.(timedOut ? "timeout" : "network", message, { engine: this.name }) ?? new Error(message);
    return Object.assign(error, { cause: e });
  }

  async executeSearch(query, page = 1, _timeFilter, context) {
    const baseUrl = this.instanceUrl || DEFAULT_INSTANCE;
    const url = buildSearchUrl(baseUrl, query, page, this);
    const doFetch = context?.fetch ?? fetch;

    const response = await doFetch(url, buildRequestInit(context)).catch((e) => {
      throw this._requestError(e, context);
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw this._requestError(e, context);
    });
    if (![data?.communities, data?.posts, data?.comments].some(Array.isArray)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseSearch(data, baseUrl, this.name);
  }
}
