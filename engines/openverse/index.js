import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseResults } from "./parse.js";

export { filters } from "./const/filters.js";

export const type = "images";

export default class OpenverseEngine {
  isClientExposed = false;
  name = "Openverse";
  bangShortcut = "openverse";

  executeSearch = async (query, page = 1, _timeFilter, context) => {
    const doFetch = context?.fetch ?? fetch;
    const url = buildSearchUrl(query, page, context);

    const response = await doFetch(url, { headers: buildHeaders(context) });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw e;
    });
    if (!Array.isArray(data?.results)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseResults(data, this.name);
  };
}
