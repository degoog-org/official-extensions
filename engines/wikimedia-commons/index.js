import { buildHeaders, buildUrl } from "./request.js";
import { describeError, errorStatus, parseResults } from "./parse.js";

export const type = "images";
export { filters } from "./const/filters.js";

export default class WikimediaCommonsEngine {
  isClientExposed = false;
  name = "Wikimedia Commons";
  bangShortcut = "wikimedia";

  executeSearch = async (query, page = 1, _timeFilter, context) => {
    const doFetch = context?.fetch ?? fetch;

    const response = await doFetch(buildUrl(query, page, context), {
      headers: buildHeaders(context),
    });

    context?.sentinel?.(response, this.name);

    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw e;
    });
    if (data?.error || (!data?.query?.pages && data?.batchcomplete === undefined)) {
      const message = `${this.name}: ${describeError(data?.error)}`;
      throw context?.engineError?.(data?.error ? errorStatus(data.error) : "parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseResults(data, this.name);
  };
}
