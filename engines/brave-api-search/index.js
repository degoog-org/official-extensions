import { SETTINGS_SCHEMA } from "./settings.js";
import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseResults } from "./parse.js";
import { MAX_OFFSET } from "./const/search.js";
import { fetchMonthlyUsage } from "./usage.js";

export { regions } from "./const/regions.js";

export default class BraveApiSearchEngine {
  isClientExposed = false;
  name = "Brave Search API";
  bangShortcut = "brave";
  settingsSchema = SETTINGS_SCHEMA;

  apiKey = "";
  safeSearch = "moderate";
  adminKey = "";

  configure(settings) {
    this.apiKey = settings.apiKey || "";
    this.safeSearch = settings.safeSearch || "moderate";
    this.adminKey = settings.adminKey || "";
  }

  routes = [
    {
      method: "get",
      path: "/usage",
      auth: true,
      doc: {
        summary: "Monthly Brave API usage",
        description: "Requests made with this Brave account in the current UTC month, total and per plan. Needs the Admin Key setting. Cached for five minutes.",
        response: "json",
      },
      handler: async () => {
        if (!this.adminKey) {
          return Response.json(
            { error: "Admin key is not configured." },
            { status: 503 }
          );
        }

        let usage;
        try {
          usage = await fetchMonthlyUsage({ adminKey: this.adminKey });
        } catch {
          return Response.json(
            { error: "Brave admin usage request failed." },
            { status: 502 }
          );
        }

        if (usage.error) {
          return Response.json(
            { error: usage.error },
            { status: usage.status ?? 502 }
          );
        }

        return Response.json({
          month: usage.month,
          periodStart: usage.periodStart,
          periodEnd: usage.periodEnd,
          totalRequests: usage.totalRequests,
          plans: usage.plans,
          dataRefreshedAt: usage.dataRefreshedAt,
          source: "brave-admin-usage-api",
        });
      },
    },
  ];

  _requestError(e, context) {
    if (e?.name === "SentinelBreach") return e;
    const timedOut = e?.name === "TimeoutError";
    const message = timedOut ? `${this.name} request timeout` : `${this.name} could not be reached`;
    const error = context?.engineError?.(timedOut ? "timeout" : "network", message, { engine: this.name }) ?? new Error(message);
    return Object.assign(error, { cause: e });
  }

  async executeSearch(query, page = 1, timeFilter, context) {
    if (!this.apiKey) return [];
    if ((page || 1) - 1 > MAX_OFFSET) return [];

    const doFetch = context?.fetch ?? fetch;
    const url = buildSearchUrl(
      query,
      page,
      timeFilter,
      this.safeSearch,
      context
    );

    const response = await doFetch(url, {
      headers: buildHeaders(this.apiKey),
    }).catch((e) => {
      throw this._requestError(e, context);
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw this._requestError(e, context);
    });
    if (data?.web ? !Array.isArray(data.web.results) : data?.type !== "search") {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseResults(data, this.name);
  }
}
