import * as cheerio from "cheerio";
import { SETTINGS_SCHEMA } from "./settings.js";
import { buildHeaders, buildSearchUrl, gsaAgent } from "./request.js";
import { isInterstitial, isSorryPage, parseDesktop, parseLite } from "./parse.js";
import { resolveGotos } from "./gotos.js";
import { SERP_READY_SELECTOR, SERP_SORRY_PATH } from "./const/serp.js";
import { napTime, sniffEid, withSei } from "./soft-captcha.js";

export { regions } from "./const/regions.js";

export const type = "videos";

const FOURPLAY_TRANSPORT = /(^|-)lolcat-4play(-transport)?$/;

export default class GoogleVideosEngine {
  isClientExposed = false;
  name = "Google Videos";
  safeSearch = "off";
  resultsFormat = "lite";
  via4play = false;
  settingsSchema = SETTINGS_SCHEMA;

  configure(settings) {
    this.via4play = FOURPLAY_TRANSPORT.test(settings.outgoingTransport || "");
    if (typeof settings.safeSearch === "string") this.safeSearch = settings.safeSearch;
    if (settings.resultsFormat === "lite" || settings.resultsFormat === "html")
      this.resultsFormat = settings.resultsFormat;
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (this.via4play || this.resultsFormat === "html") {
      return this._searchHtml(query, page, timeFilter, context);
    }
    return this._searchLite(query, page, timeFilter, context);
  }

  _sorryError(context) {
    const message = `${this.name} served its reCAPTCHA page, so it has flagged this IP`;
    if (context?.engineError) return context.engineError("captcha", message, { engine: this.name });
    return new Error(message);
  }

  _shortPageError(context, resolved, total) {
    const count = resolved ? `only ${resolved} of ${total}` : `none of the ${total}`;
    const message = `${this.name}: ${count} result links resolved`;
    if (context?.engineError) {
      return context.engineError("rate_limited", message, { engine: this.name });
    }
    return new Error(message);
  }

  _softCaptchaError(context) {
    const message = `${this.name} kept returning its soft CAPTCHA page`;
    if (context?.engineError) return context.engineError("captcha", message, { engine: this.name });
    return new Error(message);
  }

  _interstitialError(context) {
    const message = `${this.name} returned a JavaScript/consent interstitial`;
    if (context?.engineError) return context.engineError("interstitial", message, { engine: this.name });
    return new Error(message);
  }

  async _fetchChecked(url, userAgent, context) {
    let html = await this._fetchHtml(url, userAgent, context);
    const eid = sniffEid(html);
    if (eid) {
      console.warn("[google-videos] soft captcha hit, retrying with sei");
      await napTime();
      html = await this._fetchHtml(withSei(url, eid), userAgent, context);
      if (sniffEid(html)) throw this._softCaptchaError(context);
    }
    if (isSorryPage(html)) throw this._sorryError(context);
    return html;
  }

  async _searchHtml(query, page, timeFilter, context) {
    const url = buildSearchUrl(query, page, timeFilter, this.safeSearch, context);
    const userAgent = context?.userAgent?.() || gsaAgent();
    const html = await this._fetchChecked(url, userAgent, context);

    if (isInterstitial(html)) throw this._interstitialError(context);

    const links = parseDesktop(cheerio.load(html), this.name);
    const results = await resolveGotos(links, userAgent, context);
    const short = context?.emit ? results.length * 2 < links.length : results.length === 0;
    if (links.length > 0 && short && !context?.signal?.aborted) {
      throw this._shortPageError(context, results.length, links.length);
    }
    return results;
  }

  _serpMatch() {
    if (!this.via4play) return {};
    return { match: { domMatch: SERP_READY_SELECTOR, failUrlMatch: SERP_SORRY_PATH } };
  }

  async _fetchHtml(url, userAgent, context) {
    const doFetch = context?.fetch ?? fetch;
    const response = await doFetch(url, {
      headers: buildHeaders(userAgent, context),
      redirect: "follow",
      ...this._serpMatch(),
    });

    context?.sentinel?.(response, this.name);
    return response.text();
  }

  async _searchLite(query, page = 1, timeFilter, context) {
    const url = buildSearchUrl(query, page, timeFilter, this.safeSearch, context);
    const html = await this._fetchChecked(url, gsaAgent(), context);
    const results = parseLite(cheerio.load(html), this.name);
    if (results.length === 0 && isInterstitial(html)) throw this._interstitialError(context);
    return results;
  }
}
