import { extension } from "degoog";
import { openLibrary } from "./jellyfin.ts";
import { looksLikeTitle, readLocale, readQuery } from "./matching.ts";
import { openDates, openPictures } from "./reading.ts";
import Screens, { Plain } from "./screens.client.jsx";
import {
  episodeTiles,
  personScreen,
  ratingRows,
  titleScreen,
} from "./screens.ts";
import {
  findCast,
  findPerson,
  findTitles,
  loadPerson,
  loadSeason,
  loadSeasons,
  loadTitle,
  openApi,
  search,
  withMemory,
} from "./tmdb.ts";

const ONE_MINUTE = 60 * 1000;
const DEFAULT_MIN_VOTES = 50;
const KINDS = ["movie", "tv", "person"];
const NUMBER = /^\d{1,9}$/;

const _toggle = (key, label, description) => ({
  key,
  label,
  type: "toggle",
  default: "true",
  description,
});

const _numbers = (locale) => {
  const options = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  try {
    return new Intl.NumberFormat(locale || "en", options).format;
  } catch {
    return new Intl.NumberFormat("en", options).format;
  }
};

const _open = (ctx) => {
  const { settings } = ctx;
  const ask = openApi(settings.apiKey.trim(), ctx.fetch);
  const api = withMemory(ask, ctx);
  const locale = readLocale(settings.browserLanguage ? ctx.locale : undefined);
  const options = {
    translations: locale.lang ? ",translations" : "",
    withCollection: settings.collection,
  };
  const env = {
    say: (key, values) => ctx.t(`tmdb-slot.template.${key}`, values),
    tell: (key, values) => ctx.t(`tmdb-slot.screen.${key}`, values),
    picture: openPictures(ctx.signProxyUrl),
    date: openDates(ctx.locale),
    number: _numbers(ctx.locale),
    file: ctx.file,
    locale,
    shown: settings,
    library: openLibrary(
      settings,
      ctx.fetch,
      ctx.useCache("silent-library", ONE_MINUTE),
    ),
  };
  return {
    ask,
    api,
    env,
    options,
    withTitle: (item) => loadTitle(api, item, options),
    withPerson: (person) => loadPerson(api, person, options.translations),
  };
};

const _find = async (query, ctx) => {
  const { settings } = ctx;
  const { ask, api, env, options, withTitle } = _open(ctx);
  const { wantsCast, term, isAboutMedia } = await readQuery(query);
  const results = await search(ask, term);

  const starring = wantsCast && (await findCast(api, results, options));
  if (starring)
    return { screens: [await titleScreen(starring, env)], start: "cast" };

  const person = await findPerson(
    api,
    results,
    term,
    options.translations,
    settings.exactTitle,
  );
  if (person) return { screens: [await personScreen(person, env)] };

  const titles = await findTitles(
    api,
    results,
    {
      term,
      isAboutMedia,
      onlyExact: settings.exactTitle,
      minVotes: settings.minVotes,
    },
    withTitle,
  );
  return {
    screens: await Promise.all(titles.map((each) => titleScreen(each, env))),
  };
};

const _route = (path, isValid, answer) => ({
  method: "get",
  path,
  async handler(_request, ctx) {
    if (!isValid(ctx.query))
      return Response.json({ error: "Invalid request" }, { status: 400 });
    try {
      const found =
        ctx.settings.apiKey.trim() && (await answer(ctx.query, _open(ctx)));
      if (found) return Response.json(found);
    } catch {
      console.warn(`[tmdb-slot] ${path} did not load`);
    }
    return Response.json({ error: "Nothing found" }, { status: 502 });
  },
});

export default extension({
  name: "TMDb",
  description: "Shows movie/TV show details above search results.",
  isClientExposed: false,

  settingsSchema: [
    {
      key: "apiKey",
      label: "API Key",
      type: "password",
      required: true,
      secret: true,
      placeholder: "Free at themoviedb.org",
      description:
        "Key is needed in order to get cast photos, filmography, movie/TV search. Get one at https://www.themoviedb.org/settings/api",
    },
    _toggle(
      "browserLanguage",
      "Use browser language",
      "Show overviews, taglines and biographies in the visitor's browser language when TMDB has them.",
    ),
    _toggle(
      "details",
      "Show extra details",
      "Age rating, runtime or season count, status, genres, tagline and original title.",
    ),
    _toggle(
      "crew",
      "Show director and writer",
      "Director and writer for movies, creators for TV shows.",
    ),
    _toggle(
      "collection",
      "Show collection",
      "Which film of a series it is. Costs one extra request per movie in a collection.",
    ),
    _toggle(
      "personBio",
      "Show person biography",
      "Photo, birth date, place of birth and biography above a person's filmography.",
    ),
    _toggle(
      "exactTitle",
      "Exact title match",
      'Only show titles and people whose name matches the query exactly. Words like "movie" or "series" in the query still allow close matches.',
    ),
    {
      key: "minVotes",
      label: "Minimum votes",
      type: "number",
      min: "0",
      default: String(DEFAULT_MIN_VOTES),
      description:
        'Hide movies and TV shows with fewer TMDB votes than this, so obscure titles that only share a name stay out. Words like "movie" or "series" in the query skip this check. Upcoming titles always show. 0 shows everything.',
    },
    {
      key: "jellyfinUrl",
      label: "Jellyfin URL",
      type: "url",
      placeholder: "https://your-jellyfin-server.com",
      description:
        "Optional. Movies and TV shows in your library get a button that opens them in Jellyfin. Everybody who searches here can see the button and this address.",
    },
    {
      key: "jellyfinKey",
      label: "Jellyfin API key",
      type: "password",
      secret: true,
      placeholder: "Your Jellyfin API key",
      description: "Create one in Jellyfin under Dashboard > API Keys.",
    },
  ],

  slot: {
    position: "full-width-above-results",
    slotPositions: ["full-width-above-results", "above-results"],
    trigger: looksLikeTitle,
    async execute(query, ctx) {
      if (!ctx.settings.apiKey.trim()) return null;
      try {
        const { screens, start } = await _find(query, ctx);
        if (!screens.length) return null;
        const html = ctx.nojs ? (
          <Plain screens={screens} start={start} />
        ) : (
          <Screens screens={screens} start={start} />
        );
        return { title: "", html };
      } catch {
        console.warn("[tmdb-slot] the panel did not load");
        return null;
      }
    },
  },

  routes: [
    _route(
      "/screen",
      ({ kind, id }) => KINDS.includes(kind) && NUMBER.test(id),
      async ({ kind, id }, { env, withTitle, withPerson }) => {
        if (kind === "person") {
          const found = await withPerson({ id });
          return found.info && personScreen(found, env);
        }
        const found = await withTitle({ id: Number(id), media_type: kind });
        return found.details && titleScreen(found, env);
      },
    ),
    _route(
      "/season",
      ({ show, season }) => NUMBER.test(show) && NUMBER.test(season),
      async ({ show, season }, { api, env }) => {
        const found = await loadSeason(api, show, Number(season));
        return found && { tiles: episodeTiles(found, show, env) };
      },
    ),
    _route(
      "/ratings",
      ({ show }) => NUMBER.test(show),
      async ({ show }, { api, env }) => ({
        seasons: ratingRows(await loadSeasons(api, show), env),
      }),
    ),
  ],
});
