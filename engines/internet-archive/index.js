import { buildHeaders, buildSearchUrl } from "./request.js";
import { parseDocs } from "./parse.js";

export const type = "file";

export default class InternetArchiveEngine {
  isClientExposed = true;
  name = "Internet Archive";
  bangShortcut = "ia";

  async executeSearch(query, page = 1, timeFilter, context) {
    const doFetch = context?.fetch ?? fetch;
    const response = await doFetch(buildSearchUrl(query, page, timeFilter, context), {
      headers: buildHeaders(context),
    });
    context?.sentinel?.(response, this.name);
    const data = await response.json().catch((e) => {
      if (e instanceof SyntaxError) return null;
      throw e;
    });
    if (!Array.isArray(data?.response?.docs)) {
      const message = `${this.name} sent an answer without a result list`;
      throw context?.engineError?.("parse_error", message, { engine: this.name }) ?? new Error(message);
    }
    return parseDocs(data, this.name);
  }
}
