import { parseGoogleImagesHtml, isInterstitial, isSorryPage } from "./parse-html.js";
import { parseGoogleImagesJson } from "./parse-json.js";
import { SETTINGS_SCHEMA } from "./settings.js";
import { SERP_READY_SELECTOR, SERP_SORRY_PATH } from "./const/serp.js";
import {
  acceptLanguage,
  buildHtmlUrl,
  buildJsonUrl,
  goAppAgent,
  gsaAgent,
} from "./request.js";

export { filters } from "./const/filters.js";
export { regions } from "./const/regions.js";

export const type = "images";
export const description =
  "Google Images search. Pick JSON or HTML results in the engine settings. HTML results work best with the 4play (lolcat) transport.";

export default class GoogleImagesEngine {
  isClientExposed = false;
  name = "Google Images";
  safeSearch = "moderate";
  resultsFormat = "json";
  settingsSchema = SETTINGS_SCHEMA;

  configure(settings) {
    if (typeof settings.safeSearch === "string")
      this.safeSearch = settings.safeSearch;
    if (
      settings.resultsFormat === "json" ||
      settings.resultsFormat === "html"
    ) {
      this.resultsFormat = settings.resultsFormat;
    }
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (context?.handlesChallenges || this.resultsFormat === "html") {
      return this._searchHtml(query, page, timeFilter, context);
    }
    return this._searchJson(query, page, timeFilter, context);
  }

  async _searchJson(query, page, timeFilter, context) {
    const doFetch = context?.fetch ?? fetch;
    const response = await doFetch(
      buildJsonUrl(query, page, timeFilter, context, this.safeSearch),
      {
        headers: {
          "User-Agent": goAppAgent(),
          Accept: "*/*",
          "Accept-Language": acceptLanguage(context),
          Cookie: "CONSENT=YES+",
        },
      },
    );

    context?.sentinel?.(response, this.name);
    const body = await response.text();
    const results = parseGoogleImagesJson(body, this.name);
    if (results) return results;
    this._guardPage(body, context);
    throw this._breach(context, "parse_error", `${this.name} returned a page without parseable results`);
  }

  _breach(context, status, message) {
    if (context?.engineError) return context.engineError(status, message, { engine: this.name });
    return new Error(message);
  }

  _guardPage(html, context) {
    if (isSorryPage(html)) {
      throw this._breach(context, "captcha", `${this.name} served its reCAPTCHA page, so it has flagged this IP`);
    }
    if (isInterstitial(html)) {
      throw this._breach(context, "interstitial", `${this.name} returned a JavaScript/consent interstitial`);
    }
  }

  async _searchHtml(query, page, timeFilter, context) {
    const doFetch = context?.fetch ?? fetch;
    const response = await doFetch(
      buildHtmlUrl(query, page, timeFilter, context, this.safeSearch),
      {
        headers: {
          "User-Agent": gsaAgent(),
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": acceptLanguage(context),
          Cookie: "CONSENT=YES+",
        },
        redirect: "follow",
        match: { domMatch: SERP_READY_SELECTOR, failUrlMatch: SERP_SORRY_PATH },
      },
    );

    context?.sentinel?.(response, this.name);
    const html = await response.text();

    this._guardPage(html, context);

    return parseGoogleImagesHtml(html, this.name);
  }
}
