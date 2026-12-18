import { SETTINGS_SCHEMA } from "./settings.js";
import { buildBody, buildHeaders } from "./request.js";
import { parseResults } from "./parse.js";
import { API_URL, MAX_PAGE } from "./const/api.js";

export { regions } from "./const/regions.js";

export default class KagiApiSearchEngine {
  isClientExposed = false;
  name = "Kagi Search";
  bangShortcut = "kagi";
  settingsSchema = SETTINGS_SCHEMA;

  apiKey = "";
  safeSearch = true;
  lensId = "";

  configure(settings) {
    this.apiKey = (settings.apiKey || "").trim();
    this.safeSearch = settings.safeSearch !== false && settings.safeSearch !== "false";
    this.lensId = (settings.lensId || "").trim();
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (!this.apiKey) return [];
    if ((page || 1) > MAX_PAGE) return [];

    const doFetch = context?.fetch ?? fetch;
    const body = buildBody(query, page, timeFilter, { safeSearch: this.safeSearch, lensId: this.lensId }, context);
    const response = await doFetch(API_URL, { method: "POST", headers: buildHeaders(this.apiKey), body });
    context?.sentinel?.(response, this.name);
    return parseResults(await response.json(), this.name);
  }
}
