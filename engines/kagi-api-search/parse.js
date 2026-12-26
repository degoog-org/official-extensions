const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

const _publishedAt = (time) => (typeof time === "string" && ISO_DATE.test(time) ? time.slice(0, 10) : "");

export const hasResultList = (answer) => {
  if (!answer?.data || typeof answer.data !== "object") return false;
  return answer.data.search == null || Array.isArray(answer.data.search);
};

export const parseResults = (data, source) =>
  (data?.data?.search ?? [])
    .filter((item) => item?.url && item?.title)
    .map((item) => {
      const publishedAt = _publishedAt(item.time);
      return {
        title: item.title,
        url: item.url,
        snippet: item.snippet ?? "",
        source,
        thumbnail: item.image?.url ?? "",
        ...(publishedAt ? { publishedAt } : {}),
      };
    });
