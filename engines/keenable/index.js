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

    const response = await doFetch(API_URL, {
      method: "POST",
      headers: buildHeaders(this.apiKey),
      body: JSON.stringify(body),
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw e;
    });
    if (!Array.isArray(data?.results)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseResults(data, this.name, safePage);
  }
}
