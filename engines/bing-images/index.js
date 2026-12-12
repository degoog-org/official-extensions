import * as cheerio from "cheerio";
import { SETTINGS_SCHEMA } from "./settings.js";
import { buildHeaders, buildSearchUrl, resolveAdlt } from "./request.js";
import { assertResultsRelate, parseResults } from "./parse.js";

export { filters } from "./const/filters.js";
export { regions } from "./const/regions.js";

export default class BingImagesEngine {
  isClientExposed = false;
  name = "Bing Images";
  safeSearch = "moderate";
  settingsSchema = SETTINGS_SCHEMA;

  configure(settings) {
    if (typeof settings.safeSearch === "string") this.safeSearch = settings.safeSearch;
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    const adlt = resolveAdlt(this.safeSearch, context?.imageFilter?.nsfw);
    const doFetch = context?.fetch ?? fetch;
    const response = await doFetch(buildSearchUrl(query, page, timeFilter, adlt, context), {
      headers: buildHeaders(adlt, context),
      redirect: "follow",
    });
    context?.sentinel?.(response, this.name);
    const $ = cheerio.load(await response.text());
    // The async endpoint returns an HTML fragment (no <title> to validate).
    // A challenge/empty page has no result anchors; fail instead of letting
    // degoog cache an empty "ok" run (see engines/bing).
    if ($("a.iusc").length === 0) {
      throw context?.engineError?.("captcha", `${this.name} returned a challenge page (no image results)`, {
        engine: this.name,
      }) ?? new Error(`${this.name} returned a challenge page (no image results)`);
    }
    const results = parseResults($, this.name);
    assertResultsRelate(results, query, context, this.name);
    return results;
  }
}

export const type = "images";
