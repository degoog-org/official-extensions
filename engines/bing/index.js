import * as cheerio from "cheerio";
import { SETTINGS_SCHEMA } from "./settings.js";
import { buildHeaders, buildSearchUrl, resolveAdlt } from "./request.js";
import { assertResultsRelate, assertUsableResultsPage, parseResults } from "./parse.js";

export { regions } from "./const/regions.js";

export default class BingEngine {
  isClientExposed = false;
  name = "Bing";
  bangShortcut = "b";
  safeSearch = "off";
  settingsSchema = SETTINGS_SCHEMA;

  configure(settings) {
    if (typeof settings.safeSearch === "string") this.safeSearch = settings.safeSearch;
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (page > 1) return [];
    const adlt = resolveAdlt(this.safeSearch);
    const doFetch = context?.fetch ?? fetch;
    const response = await doFetch(buildSearchUrl(query, page, timeFilter, adlt, context), {
      headers: buildHeaders(adlt, context),
      redirect: "follow",
    });
    context?.sentinel?.(response, this.name);
    const $ = cheerio.load(await response.text());
    assertUsableResultsPage($, query, context, this.name);
    const results = parseResults($, this.name);
    assertResultsRelate(results, query, context, this.name);
    return results;
  }
}
