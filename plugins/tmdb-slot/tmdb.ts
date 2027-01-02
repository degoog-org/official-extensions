import { isConfident, similarity } from "./matching.ts";
import { trim } from "./trimming.ts";

const API = "https://api.themoviedb.org/3";
const MAX_TABS = 5;
const MAX_TITLE_LOOKUPS = 3;
const MAX_APPENDED = 20;
const MAX_SEASONS = 60;
const SIX_HOURS = 6 * 60 * 60 * 1000;
const PICTURES = "include_image_language=en,null";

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

export const withMemory = (api: Api, ctx: any): Api => {
  const cache = ctx.useCache("answers", SIX_HOURS);
  return async (path: string) => {
    const known = await cache.get(path);
    if (known) return known;
    const answer = await api(path);
    if (!answer) return null;
    const kept = trim(answer);
    await cache.set(path, kept);
    return kept;
  };
};

const _titlesOf = (result: any): string[] =>
  [
    result.title || result.name,
    result.original_title || result.original_name,
  ].filter(Boolean);

const _isTitle = (result: any): boolean =>
  result.media_type === "movie" || result.media_type === "tv";

export const search = async (api: Api, term: string): Promise<any[]> =>
  (await api(`search/multi?query=${encodeURIComponent(term)}`))?.results || [];

export const loadTitle = async (
  api: Api,
  item: any,
  {
    translations,
    withCollection,
  }: { translations: string; withCollection: boolean },
) => {
  const mediaType = item.media_type || "movie";
  const isShow = mediaType === "tv";
  const extras = [
    creditsKey(mediaType),
    isShow ? "content_ratings,season/1" : "release_dates",
    "images,videos,watch/providers,recommendations,external_ids",
  ].join();
  const details = await api(
    `${mediaType}/${item.id}?append_to_response=${extras}${translations}&${PICTURES}`,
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
};

export const findCast = async (
  api: Api,
  results: any[],
  options: { translations: string; withCollection: boolean },
) => {
  const item = results.find(_isTitle);
  return item?.id ? loadTitle(api, item, options) : null;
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

  const found = await loadPerson(api, person, translations);
  return found.works.length ? found : null;
};

export const loadPerson = async (
  api: Api,
  person: any,
  translations: string,
) => {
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
  const credits = (list: any, mediaType: string): any[] => {
    const seen = new Set();
    return ((useCrew ? list?.crew?.filter(inDepartment) : list?.cast) || [])
      .filter((credit: any) => !seen.has(credit.id) && seen.add(credit.id))
      .map((credit: any) => ({ ...credit, media_type: mediaType }));
  };
  const works = [
    ...credits(info?.movie_credits, "movie").filter(
      (credit) => credit.title && credit.release_date,
    ),
    ...credits(info?.tv_credits, "tv").filter(
      (credit) => credit.name && (credit.first_air_date || credit.release_date),
    ),
  ];
  return { person, info, department, works };
};

export const loadSeason = (api: Api, show: string, season: number) =>
  api(`tv/${show}/season/${season}`);

export const loadSeasons = async (api: Api, show: string): Promise<any[]> => {
  const ask = (numbers: number[]) =>
    api(
      `tv/${show}?append_to_response=${numbers
        .map((each) => `season/${each}`)
        .join()}`,
    );
  const upTo = (from: number) =>
    Array.from({ length: MAX_APPENDED }, (_each, i) => from + i);
  const first = await ask(upTo(1));
  const wanted = (first?.seasons || [])
    .map((season: any) => season.season_number)
    .filter((each: number) => each > MAX_APPENDED)
    .slice(0, MAX_SEASONS - MAX_APPENDED);
  const pages = [];
  while (wanted.length) pages.push(wanted.splice(0, MAX_APPENDED));
  const answers = [first, ...(await Promise.all(pages.map(ask)))];
  return answers
    .flatMap((answer) =>
      Object.entries(answer || {})
        .filter(([key]) => key.startsWith("season/"))
        .map(([, season]: [string, any]) => season),
    )
    .filter((season) => season?.episodes?.length)
    .sort((a, b) => a.season_number - b.season_number);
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
  load: (item: any) => ReturnType<typeof loadTitle>,
) => Promise.all((await _match(api, results, matching)).map(load));
