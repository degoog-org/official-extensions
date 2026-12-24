export const parseResults = (data, host, source) => {
  return data.query.search.map((item) => ({
    title: item.title,
    url: `https://${host}/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`,
    snippet: (item.snippet ?? "").replace(/<[^>]+>/g, "").trim(),
    source,
  }));
};
