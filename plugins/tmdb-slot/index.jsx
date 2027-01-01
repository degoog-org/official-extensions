import { extension } from "degoog";
import { looksLikeTitle, readLocale, readQuery } from "./matching.ts";
import { findCast, findPerson, findTitles, openApi, search } from "./tmdb.ts";
import { CastOnly, Person, Titles } from "./views.jsx";

const DEFAULT_LANG = "en-US";
const DEFAULT_MIN_VOTES = 50;

const _toggle = (key, label, description) => ({
  key,
  label,
  type: "toggle",
  default: "true",
  description,
});

const _panel = async (query, ctx) => {
  const { settings } = ctx;
  const api = openApi(settings.apiKey.trim(), ctx.fetch);
  const { wantsCast, term, isAboutMedia } = await readQuery(query);
  const locale = readLocale(settings.browserLanguage ? ctx.locale : undefined);
  const translations = locale.lang ? ",translations" : "";
  const say = (key) => ctx.t(`tmdb-slot.template.${key}`);
  const results = await search(api, term);

  if (wantsCast) {
    const found = await findCast(api, results);
    return found && <CastOnly found={found} say={say} />;
  }

  const person = await findPerson(
    api,
    results,
    term,
    translations,
    settings.exactTitle,
  );
  if (person) {
    const dates = /^[a-z]{2}(-[a-z]{2})?$/i.test(ctx.locale)
      ? ctx.locale
      : DEFAULT_LANG;
    return (
      <Person
        found={person}
        term={term}
        withBio={settings.personBio}
        locale={locale}
        dates={dates}
        say={say}
      />
    );
  }

  const titles = await findTitles(
    api,
    results,
    {
      term,
      isAboutMedia,
      onlyExact: settings.exactTitle,
      minVotes: settings.minVotes,
    },
    { translations, withCollection: settings.collection },
  );
  return titles.length ? (
    <Titles found={titles} shown={settings} locale={locale} say={say} />
  ) : null;
};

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
  ],

  slot: {
    position: "above-results",
    supportsNojs: false,
    trigger: looksLikeTitle,
    async execute(query, ctx) {
      if (!ctx.settings.apiKey.trim()) return null;
      try {
        const panel = await _panel(query, ctx);
        return (
          panel && { title: "", html: <div class="tm-result">{panel}</div> }
        );
      } catch {
        return null;
      }
    },
  },
});
