import {
  SITE,
  backdropOf,
  certification,
  localized,
  logoOf,
  nameOf,
  trailerOf,
  yearOf,
} from "./reading.ts";

const MAX_CAST = 24;
const MAX_KNOWN = 20;
const MAX_NEWEST = 60;
const MAX_CAREER = 160;
const MIN_CAREER = 8;
const LEADS = 3;
const SUPPORTING = 10;
const ANIMATION = 16;
const CHAT_SHOWS = [10763, 10767];
const OVER = ["Ended", "Canceled"];

const WAYS: [string, string[]][] = [
  ["stream", ["flatrate"]],
  ["free", ["free", "ads"]],
  ["rent", ["rent", "buy"]],
];

export interface Env {
  say: (key: string, values?: Record<string, string>) => string;
  tell: (key: string, values?: Record<string, string>) => string;
  picture: (path: unknown, size: string) => string;
  date: (date: string, style?: "long" | "medium") => string;
  number: (value: number) => string;
  file: (name: string) => string;
  locale: { lang: string | null; region: string };
  shown: Record<string, any>;
  library: {
    linkTo: (
      mediaType: string,
      names: string[],
      ids: Record<string, unknown>,
    ) => Promise<string>;
    ownedWith: (name: string) => Promise<Set<string>>;
  };
}

const _today = (): string => new Date().toISOString().slice(0, 10);

const _counted = (
  count: number,
  word: string,
  plural: string,
  say: Env["say"],
): string => `${count} ${say(count === 1 ? word : plural)}`;

const _namesOf = (people: any[] = []): string =>
  [...new Set(people.map((each) => each.name))].slice(0, 3).join(", ");

const _titleTile =
  ({ picture }: Env, mediaType: string) =>
  (item: any) => {
    const kind = item.media_type || mediaType;
    return {
      open: `${kind}/${item.id}`,
      href: `${SITE}/${kind}/${item.id}`,
      image: picture(item.poster_path, "w342"),
      name: nameOf(item),
      line: yearOf(item),
    };
  };

const _castPart = (cast: any[], { picture, tell }: Env) => ({
  id: "cast",
  label: tell("cast"),
  tiles: cast
    .filter((each) => each.name && each.id)
    .slice(0, MAX_CAST)
    .map((each) => ({
      open: `person/${each.id}`,
      href: `${SITE}/person/${each.id}`,
      image: picture(each.profile_path, "w342"),
      name: each.name,
      line: each.character || each.roles?.[0]?.character || "",
    })),
});

const _watchPart = (
  details: any,
  mediaType: string,
  libraryLink: string,
  { tell, picture, file, locale }: Env,
) => {
  const zone = details?.["watch/providers"]?.results?.[locale.region] || {};
  const href = zone.link || `${SITE}/${mediaType}/${details?.id}/watch`;
  const seen = new Set();
  const providers = WAYS.flatMap(([way, keys]) =>
    keys
      .flatMap((key) => zone[key] || [])
      .filter(({ provider_id: id }) => !seen.has(id) && seen.add(id))
      .map((each) => ({
        href,
        image: picture(each.logo_path, "w154"),
        name: each.provider_name,
        line: tell(way),
      })),
  );
  const own = libraryLink
    ? [
        {
          href: libraryLink,
          image: file("jellyfin.svg"),
          name: "Jellyfin",
          line: tell("yours"),
        },
      ]
    : [];
  return {
    id: "watch",
    label: tell("watch"),
    shape: "app",
    tiles: [...own, ...providers],
    note: providers.length ? tell("justWatch", { region: locale.region }) : "",
  };
};

export const episodeTiles = (
  season: any,
  show: string | number,
  { picture, date }: Env,
) =>
  (season?.episodes || []).map((each: any) => ({
    href: `${SITE}/tv/${show}/season/${each.season_number}/episode/${each.episode_number}`,
    image: picture(each.still_path, "w300"),
    name: `${each.episode_number}. ${each.name || ""}`,
    line: date(each.air_date, "medium"),
  }));

const _episodesPart = (details: any, env: Env) => {
  const seasons = (details?.seasons || [])
    .filter((season: any) => season.season_number > 0 && season.episode_count)
    .map((season: any) => ({
      number: season.season_number,
      name: season.name || `${env.say("seasonNumber")} ${season.season_number}`,
      line: [
        yearOf(season) || (season.air_date || "").slice(0, 4),
        _counted(season.episode_count, "episode", "episodes", env.say),
      ]
        .filter(Boolean)
        .join(", "),
      href: `${SITE}/tv/${details.id}/season/${season.season_number}`,
      image: env.picture(season.poster_path, "w342"),
    }));
  return {
    id: "episodes",
    label: env.tell("episodes"),
    show: details?.id,
    seasons,
    tiles:
      seasons[0]?.number === 1
        ? episodeTiles(details["season/1"], details.id, env)
        : [],
  };
};

const _collectionPart = (details: any, collection: any, env: Env) => {
  const parts = [...(collection?.parts || [])].sort((a, b) =>
    (a.release_date || "9999").localeCompare(b.release_date || "9999"),
  );
  return {
    id: "collection",
    label: env.tell("collection"),
    tiles:
      parts.length > 1
        ? parts.map((part) => ({
            ..._titleTile(env, "movie")(part),
            isThis: part.id === details?.id,
          }))
        : [],
  };
};

const _length = (details: any, mediaType: string, { say }: Env): string => {
  if (mediaType === "tv") {
    const seasons = details?.number_of_seasons;
    return seasons ? _counted(seasons, "season", "seasons", say) : "";
  }
  const total = details?.runtime;
  if (!total) return "";
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [
    hours && `${hours}${say("hoursShort")}`,
    minutes && `${minutes}${say("minutesShort")}`,
  ]
    .filter(Boolean)
    .join(" ");
};

const _years = (details: any, item: any, mediaType: string): string => {
  const year = yearOf(item) || yearOf(details);
  const last = (details?.last_air_date || "").slice(0, 4);
  return mediaType === "tv" && OVER.includes(details?.status) && last > year
    ? `${year} - ${last}`
    : year;
};

const _titleFacts = ({ details, item, mediaType }: any, env: Env): string[] => {
  const { shown, say, tell, date, locale } = env;
  const release = details?.release_date || "";
  const next = details?.next_episode_to_air?.air_date || "";
  const coming =
    mediaType === "movie" && release > _today()
      ? tell("comesOut", { date: date(release) })
      : next >= _today() && tell("nextEpisode", { date: date(next) });
  const status =
    details?.status && !["Released", ...OVER].includes(details.status)
      ? details.status
      : "";
  return [
    say(mediaType === "tv" ? "tvSeries" : "movie"),
    _years(details, item, mediaType),
    ...(shown.details
      ? [
          _length(details, mediaType, env),
          certification(details, mediaType, locale.region),
          (details?.genres || [])
            .slice(0, 2)
            .map((genre: any) => genre.name)
            .join(", "),
          coming || status,
        ]
      : []),
  ].filter(Boolean);
};

const _titleCredits = (
  { details, mediaType }: any,
  original: string,
  { shown, say, tell }: Env,
): [string, string][] => {
  const crew = details?.credits?.crew || [];
  const byJob = (...jobs: string[]) =>
    _namesOf(crew.filter((each: any) => jobs.includes(each.job)));
  const people: [string, string][] =
    mediaType === "tv"
      ? [[say("createdBy"), _namesOf(details?.created_by)]]
      : [
          [say("director"), byJob("Director")],
          [say("writer"), byJob("Screenplay", "Writer")],
        ];
  return [
    ...(shown.crew ? people : []),
    [tell("originalTitle"), shown.details ? original : ""] as [string, string],
  ].filter(([, value]) => value);
};

export const titleScreen = async (found: any, env: Env) => {
  const { item, details, mediaType, collection, cast } = found;
  const { shown, tell, picture, number, locale, library } = env;
  const name = nameOf(item) || nameOf(details);
  const original =
    details?.original_title ||
    details?.original_name ||
    item.original_title ||
    item.original_name ||
    "";
  const isSameName = original.toLowerCase() === name.toLowerCase();
  const libraryLink = await library.linkTo(mediaType, [name, original], {
    tmdb: item.id,
    imdb: details?.external_ids?.imdb_id,
    tvdb: details?.external_ids?.tvdb_id,
  });
  const trailer = trailerOf(details);
  const score = details?.vote_count ? details.vote_average : 0;
  const year = yearOf(item) || yearOf(details);
  const poster = details?.poster_path || item.poster_path;
  const backdrop = backdropOf(details) || item.backdrop_path;
  const episodes =
    mediaType === "tv" ? _episodesPart(details, env) : { id: "", seasons: [] };

  return {
    key: `${mediaType}/${item.id}`,
    href: `${SITE}/${mediaType}/${item.id}`,
    name,
    tab: [
      name,
      [mediaType === "tv" && env.say("tv"), year].filter(Boolean).join(" "),
    ]
      .filter(Boolean)
      .join(", "),
    logo: picture(logoOf(details), "w500"),
    wide: picture(backdrop, "w1280"),
    tall: picture(poster, "w342"),
    side: backdrop ? "" : picture(poster, "w780"),
    score: shown.details && score ? number(score) : "",
    facts: _titleFacts(found, env),
    parts: [
      episodes.seasons.length && episodes,
      episodes.seasons.length &&
        details?.vote_count && {
          id: "best",
          label: tell("bestEpisodes"),
          show: details.id,
        },
      {
        id: "story",
        label: tell("story"),
        tagline: shown.details ? localized(details, "tagline", locale) : "",
        text: localized(details, "overview", locale) || item.overview || "",
        credits: _titleCredits(found, isSameName ? "" : original, env),
        actions: [
          libraryLink && {
            href: libraryLink,
            label: tell("openJellyfin"),
            isMain: true,
          },
          trailer && { href: trailer, label: tell("trailer"), icon: "play" },
        ].filter(Boolean),
      },
      _castPart(cast, env),
      _watchPart(details, mediaType, libraryLink, env),
      _collectionPart(details, collection, env),
      {
        id: "similar",
        label: tell("similar"),
        tiles: (details?.recommendations?.results || [])
          .filter((each: any) => nameOf(each) && each.media_type !== "person")
          .map(_titleTile(env, mediaType)),
      },
    ].filter(
      (part: any) =>
        part &&
        (!part.tiles || part.tiles.length || part.seasons?.length) &&
        (part.id !== "story" ||
          part.text ||
          part.credits.length ||
          part.actions.length),
    ),
  };
};

const _isAsThemselves = ({ character, genre_ids: genres = [] }: any) =>
  /\b(self|himself|herself)\b/i.test(character || "") ||
  genres.some((genre: number) => CHAT_SHOWS.includes(genre));

const _partSize = ({ order, episode_count: episodes }: any): number => {
  if (episodes) return Math.min(1, episodes / 10);
  if (order === undefined || order <= LEADS) return 1;
  return order <= SUPPORTING ? 0.4 : 0.1;
};

const _weight = (work: any): number => (work.vote_count || 0) * _partSize(work);

const _sinceWhen = (work: any): string =>
  work.release_date || work.first_credit_air_date || work.first_air_date || "";

const _careerPart = (works: any[], { picture, tell }: Env) => {
  const shown = works
    .filter((work) => work.poster_path && _sinceWhen(work))
    .slice(0, MAX_CAREER)
    .sort((a, b) => _weight(b) - _weight(a));
  const years = shown.map((work) => Number(_sinceWhen(work).slice(0, 4)));
  return {
    id: "career",
    label: tell("career"),
    from: Math.min(...years),
    to: Math.max(...years),
    works:
      shown.length >= MIN_CAREER
        ? shown.map((work, i) => ({
            year: years[i],
            open: `${work.media_type}/${work.id}`,
            href: `${SITE}/${work.media_type}/${work.id}`,
            image: picture(work.poster_path, "w92"),
            name: nameOf(work),
            role: work.character || work.job || "",
          }))
        : [],
  };
};

export const personScreen = async (
  { person, info, department, works }: any,
  env: Env,
) => {
  const { shown, say, tell, picture, date, locale, library, file } = env;
  const name = info?.name || person.name || "";
  const owned = await library.ownedWith(name);
  const played = works.filter((work: any) => !_isAsThemselves(work));
  const own = played.length ? played : works;
  const newest = [...own].sort((a, b) =>
    _sinceWhen(b).localeCompare(_sinceWhen(a)),
  );
  const known = [...own].sort((a, b) => _weight(b) - _weight(a));
  const inPerson = known.filter(
    (work) =>
      work.backdrop_path &&
      _partSize(work) === 1 &&
      !work.genre_ids?.includes(ANIMATION),
  );
  const backdrop =
    (department === "Acting" ? inPerson[0] : undefined)?.backdrop_path ||
    known.find((work) => work.backdrop_path)?.backdrop_path;
  const portrait = shown.personBio
    ? info?.profile_path || person.profile_path
    : "";
  const tile = (work: any) => ({
    ..._titleTile(env, "movie")(work),
    line: [yearOf(work), work.character || work.job].filter(Boolean).join(", "),
    badge: owned.has(`${work.media_type}/${work.id}`)
      ? { image: file("jellyfin.svg"), label: tell("inJellyfin") }
      : undefined,
  });
  const born = [date(info?.birthday), info?.place_of_birth]
    .filter(Boolean)
    .join(", ");
  const biography = shown.personBio ? localized(info, "biography", locale) : "";

  return {
    key: `person/${person.id}`,
    href: `${SITE}/person/${person.id}`,
    name,
    face: picture(portrait, "w185"),
    wide: picture(backdrop, "w1280"),
    side: backdrop ? "" : picture(portrait, "h632"),
    facts: shown.personBio
      ? [
          department,
          born && `${say("born")} ${born}`,
          info?.deathday && `${say("died")} ${date(info.deathday)}`,
        ].filter(Boolean)
      : [],
    parts: [
      {
        id: "known",
        label: tell("knownFor"),
        tiles: known.slice(0, MAX_KNOWN).map(tile),
      },
      _careerPart(newest, env),
      {
        id: "newest",
        label: tell("newest"),
        tiles: newest.length > 1 ? newest.slice(0, MAX_NEWEST).map(tile) : [],
      },
      {
        id: "life",
        label: tell("life"),
        text: biography,
        credits: [],
        actions: [],
      },
    ].filter((part: any) =>
      part.id === "life"
        ? part.text
        : (part.tiles || part.works || []).length > 0,
    ),
  };
};

export const ratingRows = (seasons: any[], { say, number }: Env) =>
  seasons.map((season) => ({
    number: season.season_number,
    name: season.name || `${say("seasonNumber")} ${season.season_number}`,
    episodes: season.episodes.map((each: any) => ({
      number: each.episode_number,
      name: each.name || "",
      score: each.vote_count ? each.vote_average : 0,
      votes: each.vote_count || 0,
      rated: each.vote_count ? number(each.vote_average) : "",
    })),
  }));
