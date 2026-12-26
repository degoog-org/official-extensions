import { SETTINGS_SCHEMA } from "./settings.js";
import { buildHeaders, buildSearchUrl } from "./request.js";
import { isEmptyPage, parseResults } from "./parse.js";

export { regions } from "./const/regions.js";

export const type = "videos";
export const description =
  "Brave video search (HTML scraping). Results are parsed from the Brave Search video results page.";

export default class BraveVideosEngine {
  isClientExposed = false;
  name = "Brave Videos";
  bangShortcut = "bravev";
  safeSearch = "moderate";
  settingsSchema = SETTINGS_SCHEMA;

  configure(settings) {
    if (typeof settings.safeSearch === "string")
      this.safeSearch = settings.safeSearch;
  }

  async executeSearch(query, page = 1, _timeFilter, context) {
    const doFetch = context?.fetch ?? fetch;
    const response = await doFetch(buildSearchUrl(query, page, this.safeSearch), {
      headers: buildHeaders(context, this.safeSearch),
      redirect: "follow",
    });
    context?.sentinel?.(response, this.name);
    const html = await response.text();
    const results = parseResults(html, this.name);
    if (results.length === 0 && !isEmptyPage(html)) throw this._unreadableError(context);
    return results;
  }

  _unreadableError(context) {
    const message = `${this.name} returned a page without readable results`;
    if (context?.engineError) return context.engineError("parse_error", message, { engine: this.name });
    return new Error(message);
  }
}
