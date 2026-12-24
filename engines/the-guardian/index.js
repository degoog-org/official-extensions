import { SETTINGS_SCHEMA } from "./settings.js";
import { buildHeaders, buildUrl } from "./request.js";
import { parseResults } from "./parse.js";

export const type = "news";

export default class TheGuardianEngine {
  isClientExposed = false;
  name = "The Guardian";
  bangShortcut = "guardian";

  settingsSchema = SETTINGS_SCHEMA;

  apiKey = "";

  configure(settings) {
    this.apiKey = settings?.apiKey || "";
  }

  _requestError(e, context) {
    if (e?.name === "SentinelBreach") return e;
    const reason = `${e?.name} ${e?.message}`.replace(/https?:\/\/\S+/g, "");
    const timedOut = /timeout|timed out/i.test(reason);
    const message = timedOut ? `${this.name} request timeout` : `${this.name} could not be reached`;
    return context?.engineError?.(timedOut ? "timeout" : "network", message, { engine: this.name }) ?? new Error(message);
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (!this.apiKey) return [];
    const doFetch = context?.fetch ?? fetch;
    const url = buildUrl(query, page, timeFilter, this.apiKey, context);

    const response = await doFetch(url, { headers: buildHeaders(context) }).catch((e) => {
      throw this._requestError(e, context);
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw this._requestError(e, context);
    });
    if (!Array.isArray(data?.response?.results)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseResults(data, this.name);
  }
}
