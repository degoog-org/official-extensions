import { isConfident, similarity } from "./matching.ts";

const API = "https://api.themoviedb.org/3";
const MAX_TABS = 5;
const MAX_TITLE_LOOKUPS = 3;
const MAX_FILMS = 30;

export const creditsKey = (mediaType: string): string =>
  mediaType === "tv" ? "aggregate_credits" : "credits";

export const openApi =
  (key: string, fetchFn: (url: string) => Promise<Response>) =>
  async (path: string) => {
    const join = path.includes("?") ? "&" : "?";
    const res = await fetchFn(
      `${API}/${path}${join}api_key=${encodeURIComponent(key)}&language=en-US`,
    );
    if (res.status === 401)
      console.warn("[tmdb-slot] themoviedb.org refused the API key");
    return res.ok ? res.json() : null;
  };

type Api = ReturnType<typeof openApi>;

const _titlesOf = (result: any): string[] =>
  [
    result.title || result.name,
    result.original_title || result.original_name,
  ].filter(Boolean);

const _isTitle = (result: any): boolean =>
  result.media_type === "movie" || result.media_type === "tv";

export const search = async (api: Api, term: string): Promise<any[]> =>
  (await api(`search/multi?query=${encodeURIComponent(term)}`))?.results || [];

export const findCast = async (api: Api, results: any[]) => {
  const item = results.find(_isTitle) || results[0];
  if (!item?.id) return null;
  const mediaType = item.media_type || "movie";
  const credits = await api(`${mediaType}/${item.id}/${creditsKey(mediaType)}`);
  return { item, mediaType, cast: credits?.cast || [] };
};

export const findPerson = async (
  api: Api,
  results: any[],
  term: string,
  translations: string,
  onlyExact: boolean,
) => {
  const person = results.find((result) => result.media_type === "person");
  const matching = { isAboutMedia: false, onlyExact };
  if (
    !person?.id ||
    !isConfident(
      term,
      person.title || person.name,
      person.popularity || 0,
      matching,
    )
  )
    return null;

  const info = await api(
    `person/${person.id}?append_to_response=movie_credits,tv_credits${translations}`,
  );
  const department =
    info?.known_for_department || person.known_for_department || "Acting";
  const inDepartment = (credit: any) => credit.department === department;
  const useCrew =
    department !== "Acting" &&
    [info?.movie_credits, info?.tv_credits].some((list) =>
      list?.crew?.some(inDepartment),
    );
  const credits = (list: any): any[] => {
    const seen = new Set();
    return (
      (useCrew ? list?.crew?.filter(inDepartment) : list?.cast) || []
    ).filter((credit: any) => !seen.has(credit.id) && seen.add(credit.id));
  };

  const movies = credits(info?.movie_credits)
    .map((credit) => ({ ...credit, media_type: "movie" }))
    .filter((credit) => credit.title && credit.release_date)
    .sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""));
  const shows = credits(info?.tv_credits)
    .map((credit) => ({ ...credit, media_type: "tv" }))
    .filter(
      (credit) => credit.name && (credit.first_air_date || credit.release_date),
    )
    .sort((a, b) =>
      (b.first_air_date || b.release_date || "").localeCompare(
        a.first_air_date || a.release_date || "",
      ),
    );

  const films = [...movies, ...shows].slice(0, MAX_FILMS);
  return films.length ? { person, info, department, films } : null;
};

const _allTitles = async (api: Api, result: any): Promise<string[]> => {
  const data = await api(
    `${result.media_type}/${result.id}/translations`,
  ).catch(() => null);
  return [
    result.original_title,
    result.original_name,
    ...(data?.translations || []).map(
      (each: any) => each.data?.title || each.data?.name,
    ),
  ].filter(Boolean);
};

interface Matching {
  term: string;
  isAboutMedia: boolean;
  onlyExact: boolean;
  minVotes: number;
}

const _match = async (
  api: Api,
  results: any[],
  { term, isAboutMedia, onlyExact, minVotes }: Matching,
) => {
  const media = results.filter(_isTitle);
  const today = new Date().toISOString().slice(0, 10);
  const fits = (result: any, title: string, aboutMedia: boolean) =>
    isConfident(term, title, result.popularity || 0, {
      isAboutMedia: aboutMedia,
      onlyExact,
    });

  let matches = media
    .filter((result) =>
      _titlesOf(result).some((title) => fits(result, title, isAboutMedia)),
    )
    .filter(
      (result) =>
        isAboutMedia ||
        (result.vote_count || 0) >= minVotes ||
        (result.release_date || result.first_air_date || "") > today,
    );

  if (!matches.length && isAboutMedia) {
    const candidates = media.slice(0, MAX_TITLE_LOOKUPS);
    const titles = await Promise.all(
      candidates.map((result) => _allTitles(api, result)),
    );
    matches = candidates.filter((result, i) =>
      titles[i].some((title) => fits(result, title, true)),
    );
  }

  const exact = new Set(
    matches.filter((result) =>
      _titlesOf(result).some((title) => similarity(term, title) >= 1),
    ),
  );
  const ranked = matches
    .sort(
      (a, b) =>
        Number(exact.has(b)) - Number(exact.has(a)) ||
        (b.popularity || 0) - (a.popularity || 0),
    )
    .slice(0, MAX_TABS);

  return [
    ...new Map(
      ranked.map((result) => [`${result.media_type}-${result.id}`, result]),
    ).values(),
  ];
};

export const findTitles = async (
  api: Api,
  results: any[],
  matching: Matching,
  {
    translations,
    withCollection,
  }: { translations: string; withCollection: boolean },
) =>
  Promise.all(
    (await _match(api, results, matching)).map(async (item) => {
      const mediaType = item.media_type || "movie";
      const ratings = mediaType === "tv" ? "content_ratings" : "release_dates";
      const details = await api(
        `${mediaType}/${item.id}?append_to_response=${creditsKey(mediaType)},${ratings}${translations}`,
      );
      const collectionId = withCollection && details?.belongs_to_collection?.id;
      const collection = collectionId
        ? await api(`collection/${collectionId}`).catch(() => null)
        : null;
      return {
        item,
        mediaType,
        details,
        collection,
        cast: details?.[creditsKey(mediaType)]?.cast || [],
      };
    }),
  );
