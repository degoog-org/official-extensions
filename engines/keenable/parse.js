import { PAGE_SIZE } from "./const/search.js";

export const parseResults = (data, source, page = 1) => {
  const safePage = Math.max(page || 1, 1);
  const offset = (safePage - 1) * PAGE_SIZE;
  const items = data?.results ?? [];
  if (offset >= items.length) return [];

  return items.slice(offset, offset + PAGE_SIZE).map((item) => ({
    title: item.title ?? "",
    url: item.url ?? "",
    snippet: item.snippet ?? "",
    source,
    thumbnail: "",
  }));
};
