import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseItems } from "./parse.js";

export { filters } from "./const/filters.js";

export const type = "images";

export default class NasaImagesEngine {
  isClientExposed = false;
  name = "NASA Images";
  bangShortcut = "nasa";

  executeSearch = async (query, page = 1, _timeFilter, context) => {
    const doFetch = context?.fetch ?? fetch;

    const response = await doFetch(buildSearchUrl(query, page), {
      headers: buildHeaders(context),
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw e;
    });
    if (!Array.isArray(data?.collection?.items)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseItems(data, this.name);
  };
}
