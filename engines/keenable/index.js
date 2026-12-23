import { SETTINGS_SCHEMA } from "./settings.js";
import { API_URL, buildHeaders, buildRequestBody } from "./request.js";
import { parseResults } from "./parse.js";
import { MAX_RESULTS, PAGE_SIZE } from "./const/search.js";

export default class KeenableSearchEngine {
  isClientExposed = false;
  name = "Keenable";
  bangShortcut = "keenable";
  settingsSchema = SETTINGS_SCHEMA;

  apiKey = "";

  configure(settings) {
    this.apiKey = settings.apiKey || "";
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (!this.apiKey) return [];
    const safePage = Math.max(page || 1, 1);
    if ((safePage - 1) * PAGE_SIZE >= MAX_RESULTS) return [];

    const doFetch = context?.fetch ?? fetch;
    const body = buildRequestBody(query, safePage, timeFilter, context);

    try {
      const response = await doFetch(API_URL, {
        method: "POST",
        headers: buildHeaders(this.apiKey),
        body: JSON.stringify(body),
      });
      context?.sentinel?.(response, this.name);
      if (!response.ok) return [];
      return parseResults(await response.json(), this.name, safePage);
    } catch (e) {
      if (e?.name === "SentinelBreach") throw e;
      return [];
    }
  }
}
