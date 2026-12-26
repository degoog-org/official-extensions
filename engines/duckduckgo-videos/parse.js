import { CHALLENGE_RESPONSE_TYPE, CHALLENGE_STATUS, RESPONSE_TYPE } from "./const/search.js";

const _breach = (context, status, message, name) =>
  context?.engineError?.(status, message, { engine: name }) ??
  Object.assign(new Error(message), { status });

const _challenged = (context, name) =>
  _breach(context, "captcha", `${name} returned a bot challenge`, name);

export const extractVqd = (html, status, context, name) => {
  const match = html.match(/vqd=['"]([^'"]+)['"]/);
  if (match) return match[1];
  if (status === CHALLENGE_STATUS) throw _challenged(context, name);
  throw _breach(context, "parse_error", `${name} returned a page without a search token`, name);
};

const _items = (data, context, name) => {
  if (Array.isArray(data?.results)) return data.results;
  if (data?.response_type === CHALLENGE_RESPONSE_TYPE) throw _challenged(context, name);
  if (data?.response_type === RESPONSE_TYPE && data.results == null) return [];
  throw _breach(context, "parse_error", `${name} returned an answer without results`, name);
};

const _thumbnail = (images) => {
  if (!images || typeof images !== "object") return "";
  return images.small ?? images.medium ?? images.large ?? "";
};

export const parseVideos = (data, name, context) =>
  _items(data, context, name)
    .map((item) => ({
      title: item.title ?? "",
      url: item.content ?? "",
      snippet: item.description ?? "",
      source: name,
      thumbnail: _thumbnail(item.images),
      duration: item.duration ?? "",
    }))
    .filter((r) => r.url && r.title);
