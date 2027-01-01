const TIMEOUT = 2500;
const MAX_OWNED = 300;

type Fetch = (
  url: string,
  init?: RequestInit & { proxy?: boolean },
) => Promise<Response>;

interface Memory {
  get: (key: string) => unknown;
  set: (key: string, value: boolean) => unknown;
}

const _idsOf = (item: any): Record<string, string> =>
  Object.fromEntries(
    Object.entries(item?.ProviderIds || {}).map(([name, id]) => [
      name.toLowerCase(),
      String(id),
    ]),
  );

const _isSame = (item: any, ids: Record<string, unknown>): boolean => {
  const known = _idsOf(item);
  if (known.tmdb) return known.tmdb === String(ids.tmdb);
  return ["imdb", "tvdb"].some(
    (name) => ids[name] && known[name] === String(ids[name]),
  );
};

export const openLibrary = (
  {
    jellyfinUrl = "",
    jellyfinKey = "",
  }: { jellyfinUrl?: string; jellyfinKey?: string },
  fetchFn: Fetch,
  silent: Memory,
) => {
  const server = jellyfinUrl.trim().replace(/\/+$/, "");
  const key = jellyfinKey.trim();

  const list = async (params: Record<string, string>): Promise<any[]> => {
    if (!server || !key || (await silent.get(server))) return [];
    const query = new URLSearchParams({
      Recursive: "true",
      Fields: "ProviderIds",
      ...params,
    });
    try {
      const res = await fetchFn(`${server}/Items?${query}`, {
        headers: {
          "X-Emby-Token": key,
          Authorization: `MediaBrowser Token="${key}"`,
        },
        proxy: false,
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (res.ok) return (await res.json())?.Items || [];
      console.warn(`[tmdb-slot] Jellyfin answered ${res.status}`);
    } catch {
      console.warn("[tmdb-slot] Jellyfin did not answer");
      await silent.set(server, true);
    }
    return [];
  };

  return {
    linkTo: async (
      mediaType: string,
      names: string[],
      ids: Record<string, unknown>,
    ): Promise<string> => {
      const found = await Promise.all(
        [...new Set(names.filter(Boolean))].map((name) =>
          list({
            IncludeItemTypes: mediaType === "tv" ? "Series" : "Movie",
            SearchTerm: name,
            Limit: "25",
          }),
        ),
      );
      const match = found.flat().find((item) => item.Id && _isSame(item, ids));
      if (!match) return "";
      const on = match.ServerId ? `&serverId=${match.ServerId}` : "";
      return `${server}/web/#/details?id=${match.Id}${on}`;
    },

    ownedWith: async (name: string): Promise<Set<string>> => {
      const items = await list({
        IncludeItemTypes: "Movie,Series",
        Person: name,
        Limit: String(MAX_OWNED),
      });
      return new Set(
        items
          .filter((item) => _idsOf(item).tmdb)
          .map(
            (item) =>
              `${item.Type === "Series" ? "tv" : "movie"}/${_idsOf(item).tmdb}`,
          ),
      );
    },
  };
};
