import { SETTINGS_SCHEMA } from "./settings.js";
import { buildBody, buildHeaders, normalizeApiUrl, normalizeMaxPages } from "./request.js";
import { hasResultList, parseResults } from "./parse.js";
import { DEFAULT_API_URL, MAX_PAGE } from "./const/api.js";

export default class KagiApiSearchEngine {
  isClientExposed = false;
  name = "Kagi Search";
  bangShortcut = "kagi";
  settingsSchema = SETTINGS_SCHEMA;

  apiKey = "";
  safeSearch = true;
  lensId = "";
  maxPages = MAX_PAGE;
  apiUrl = DEFAULT_API_URL;

  configure(settings) {
    this.apiKey = (settings.apiKey || "").trim();
    this.safeSearch = settings.safeSearch !== false && settings.safeSearch !== "false";
    this.lensId = (settings.lensId || "").trim();
    this.maxPages = normalizeMaxPages(settings.maxPages);
    this.apiUrl = normalizeApiUrl(settings.apiUrl);
  }

  _requestError(e, context) {
    if (e?.name === "SentinelBreach") return e;
    const timedOut = e?.name === "TimeoutError";
    const message = timedOut ? `${this.name} request timeout` : `${this.name} could not be reached`;
    const error = context?.engineError?.(timedOut ? "timeout" : "network", message, { engine: this.name }) ?? new Error(message);
    return Object.assign(error, { cause: e });
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (!this.apiKey) return [];
    context?.pagination?.({ total: this.maxPages });
    if ((page || 1) > this.maxPages) return [];

    const doFetch = context?.fetch ?? fetch;
    const body = buildBody(query, page, timeFilter, { safeSearch: this.safeSearch, lensId: this.lensId }, context);
    const response = await doFetch(this.apiUrl, { method: "POST", headers: buildHeaders(this.apiKey), body }).catch((e) => {
      throw this._requestError(e, context);
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw this._requestError(e, context);
    });
    if (!hasResultList(data)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseResults(data, this.name);
  }
}
