import { ERROR_CODE_RE, ERROR_TEXTS } from "./const/wiki.js";

export const parseResults = (data, host, source) => {
  return data.query.search.map((item) => ({
    title: item.title,
    url: `https://${host}/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`,
    snippet: (item.snippet ?? "").replace(/<[^>]+>/g, "").trim(),
    source,
  }));
};

export const describeError = (error) => {
  if (!error) return "the answer has no result list";
  if (typeof error.code !== "string" || !ERROR_CODE_RE.test(error.code)) return "the API answered with an error";
  const known = ERROR_TEXTS.find(([part]) => error.code.includes(part));
  return `${known ? known[1] : "the API answered with an error"} (${error.code})`;
};
