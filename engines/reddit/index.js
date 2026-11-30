import { PAGES_PER_RUN } from "./const/feed.js";
import { buildSettingsSchema } from "./settings.js";
import { buildHeaders, buildUrl } from "./request.js";
import { cleanCookie, cookieExpiry } from "./cookie.js";
import { nextCursor, parsePosts } from "./parse.js";
import { translate } from "./translate.js";

export default class RedditEngine {
  isClientExposed = false;
  name = "Reddit";
  bangShortcut = "r";
  includeNsfw = "false";
  sortBy = "hot";
  cookie = "";

  get settingsSchema() {
    return buildSettingsSchema(this.t, this.cookie);
  }

  configure(settings) {
    if (typeof settings.includeNsfw === "string") this.includeNsfw = settings.includeNsfw;
    if (typeof settings.sortBy === "string") this.sortBy = settings.sortBy;
    if (typeof settings.sessionCookie === "string") this.cookie = cleanCookie(settings.sessionCookie);
  }

  _cookieError(context, key, fallback, vars) {
    const message = translate(this.t, key, fallback, vars);
    return context?.engineError?.("blocked", message, { engine: this.name }) ?? new Error(message);
  }

  async _fetchPage(doFetch, query, timeFilter, cursor, context) {
    const response = await doFetch(buildUrl(query, this.sortBy, timeFilter, cursor), {
      headers: buildHeaders(context, this.cookie),
    });
    if (response.status === 401 || response.status === 403) {
      throw this._cookieError(
        context,
        "errors.rejected",
        "Reddit rejected the session cookie. It may have expired or been signed out. Paste a fresh one in the Reddit engine settings.",
      );
    }
    context?.sentinel?.(response, this.name);
    return response.text();
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (!this.cookie) return [];

    const expiry = cookieExpiry(this.cookie);
    if (expiry && expiry <= Date.now()) {
      throw this._cookieError(
        context,
        "errors.expired",
        "The Reddit session cookie expired on {date}. Paste a fresh one in the Reddit engine settings.",
        { date: new Date(expiry).toISOString().slice(0, 10) },
      );
    }

    const doFetch = context?.fetch ?? fetch;
    const skip = (Math.max(1, page) - 1) * PAGES_PER_RUN;
    const carried = page > 1 ? context?.carried?.cursor : "";
    let cursor = carried || "";
    let walked = carried ? PAGES_PER_RUN : 0;

    while (walked < skip) {
      cursor = nextCursor(await this._fetchPage(doFetch, query, timeFilter, cursor, context));
      walked++;
      if (!cursor) return [];
    }

    const opts = { source: this.name, includeNsfw: this.includeNsfw === "true", t: this.t };
    const seen = new Set();
    const results = [];

    for (let i = 0; i < PAGES_PER_RUN; i++) {
      const html = await this._fetchPage(doFetch, query, timeFilter, cursor, context);
      for (const result of parsePosts(html, opts)) {
        if (seen.has(result.url)) continue;
        seen.add(result.url);
        results.push(result);
      }
      cursor = nextCursor(html);
      if (!cursor) break;
    }

    if (page === 1 && cursor) context?.carry?.({ cursor });

    return results;
  }
}
