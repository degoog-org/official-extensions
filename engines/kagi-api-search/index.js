import { SETTINGS_SCHEMA } from "./settings.js";
import { buildBody, buildHeaders, normalizeApiUrl, normalizeMaxPages } from "./request.js";
import { parseResults } from "./parse.js";
import { DEFAULT_API_URL, MAX_PAGE } from "./const/api.js";

export { regions } from "./const/regions.js";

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

  async executeSearch(query, page = 1, timeFilter, context) {
    if (!this.apiKey) return [];
    context?.pagination?.({ total: this.maxPages });
    if ((page || 1) > this.maxPages) return [];

    const doFetch = context?.fetch ?? fetch;
    const body = buildBody(query, page, timeFilter, { safeSearch: this.safeSearch, lensId: this.lensId }, context);
    const response = await doFetch(this.apiUrl, { method: "POST", headers: buildHeaders(this.apiKey), body });
    context?.sentinel?.(response, this.name);
    return parseResults(await response.json(), this.name);
  }
}
