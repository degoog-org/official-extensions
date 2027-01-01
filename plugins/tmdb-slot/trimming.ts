import { backdropIn, certified, isTrailer, logoIn } from "./reading.ts";

const MAX_CAST = 24;
const JOBS = ["Director", "Screenplay", "Writer"];
const WAYS = ["flatrate", "free", "ads", "rent", "buy"];
const TEXTS = ["title", "name", "overview", "tagline", "biography"];

const _pick =
  (...fields: string[]) =>
  (item: any): any =>
    Object.fromEntries(
      fields
        .filter((field) => item?.[field] !== undefined)
        .map((field) => [field, item[field]]),
    );

const _work = _pick(
  "id",
  "media_type",
  "title",
  "name",
  "release_date",
  "first_air_date",
  "first_credit_air_date",
  "poster_path",
  "backdrop_path",
  "vote_count",
  "genre_ids",
  "character",
  "job",
  "department",
  "order",
  "episode_count",
);
const _provider = _pick("provider_id", "provider_name", "logo_path");
const _episode = _pick(
  "season_number",
  "episode_number",
  "name",
  "still_path",
  "air_date",
  "vote_average",
  "vote_count",
);

const _credits = ({ cast = [], crew = [] }: any) => ({
  cast: cast
    .filter((each: any) => each.name && each.id)
    .slice(0, MAX_CAST)
    .map((each: any) => ({
      id: each.id,
      name: each.name,
      profile_path: each.profile_path,
      character: each.character || each.roles?.[0]?.character,
    })),
  crew: crew
    .filter((each: any) => JOBS.includes(each.job))
    .map(_pick("name", "job")),
});

const _works = ({ cast = [], crew = [] }: any) => ({
  cast: cast.map(_work),
  crew: crew.map(_work),
});

const _translation = ({ data, ...place }: any) => ({
  ..._pick("iso_639_1", "iso_3166_1")(place),
  data: Object.fromEntries(
    TEXTS.filter((field) => data?.[field]).map((field) => [field, data[field]]),
  ),
});

const _zone = (zone: any) => ({
  link: zone.link,
  ...Object.fromEntries(
    WAYS.filter((way) => zone[way]).map((way) => [
      way,
      zone[way].map(_provider),
    ]),
  ),
});

const PARTS: Record<string, (part: any) => unknown> = {
  credits: _credits,
  aggregate_credits: _credits,
  movie_credits: _works,
  tv_credits: _works,
  parts: (parts) => parts.map(_work),
  episodes: (episodes) => episodes.map(_episode),
  seasons: (seasons) =>
    seasons.map(
      _pick(
        "season_number",
        "episode_count",
        "name",
        "air_date",
        "poster_path",
      ),
    ),
  recommendations: ({ results = [] }) => ({ results: results.map(_work) }),
  videos: ({ results = [] }) => ({ results: results.filter(isTrailer) }),
  images: (images) => ({
    logos: [logoIn(images)].filter(Boolean),
    backdrops: [backdropIn(images)].filter(Boolean),
  }),
  release_dates: ({ results = [] }) => ({
    results: results.map((each: any) => ({
      iso_3166_1: each.iso_3166_1,
      release_dates: [{ certification: certified(each) }],
    })),
  }),
  translations: (part) =>
    Array.isArray(part)
      ? part.map(_translation)
      : { translations: (part.translations || []).map(_translation) },
  "watch/providers": ({ results = {} }) => ({
    results: Object.fromEntries(
      Object.entries(results).map(([region, zone]) => [region, _zone(zone)]),
    ),
  }),
};

export const trim = (answer: any): any =>
  Object.fromEntries(
    Object.entries(answer).map(([name, part]) => {
      if (part && name.startsWith("season/")) return [name, trim(part)];
      return [name, part && PARTS[name] ? PARTS[name](part) : part];
    }),
  );
