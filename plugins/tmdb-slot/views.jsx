import { Accordion, Card, Grid, Tabs } from "degoog";

const SITE = "https://www.themoviedb.org";
const IMAGES = "https://image.tmdb.org/t/p";
const FALLBACK_REGION = "US";
const MAX_CAST = 24;

const _image = (path, size = "w185") => {
  const clean = typeof path === "string" ? path.trim() : "";
  if (!clean) return "";
  return `${IMAGES}/${size}${clean.startsWith("/") ? clean : `/${clean}`}`;
};

const _joined = (parts) =>
  parts.filter(Boolean).map((part, i) => (i ? [" · ", part] : part));

const _localized = (details, field, { lang, region }) => {
  if (!lang) return details?.[field] || "";
  const matches = (details?.translations?.translations || []).filter(
    (each) => each.iso_639_1 === lang && each.data?.[field],
  );
  const match =
    matches.find((each) => each.iso_3166_1 === region) || matches[0];
  return match?.data[field] || details?.[field] || "";
};

const _yearOf = (item, details) =>
  (
    item.release_date ||
    item.first_air_date ||
    details?.release_date ||
    details?.first_air_date ||
    ""
  ).slice(0, 4);

const _typeName = (mediaType, say) =>
  say(mediaType === "tv" ? "tvSeries" : "movie");

const _castHeading = (mediaType, say) =>
  say(mediaType === "tv" ? "seriesCast" : "topBilledCast");

const _counted = (count, word, plural, say) =>
  `${count} ${say(count !== 1 ? plural : word)}`;

const _certification = (details, mediaType, region) => {
  const certOf = (entry) =>
    mediaType === "tv"
      ? entry?.rating
      : entry?.release_dates?.find((date) => date.certification)?.certification;
  const results =
    (mediaType === "tv" ? details?.content_ratings : details?.release_dates)
      ?.results || [];
  return (
    certOf(results.find((entry) => entry.iso_3166_1 === region)) ||
    certOf(results.find((entry) => entry.iso_3166_1 === FALLBACK_REGION)) ||
    ""
  );
};

const _length = (details, mediaType, say) => {
  if (mediaType === "tv") {
    const seasons = details?.number_of_seasons;
    const episodes = details?.number_of_episodes;
    return [
      seasons && _counted(seasons, "season", "seasons", say),
      episodes && _counted(episodes, "episode", "episodes", say),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const total = details?.runtime;
  if (!total) return "";
  const hours = Math.floor(total / 60);
  return hours
    ? `${hours}${say("hoursShort")} ${total % 60}${say("minutesShort")}`
    : `${total}${say("minutesShort")}`;
};

const _crew = (details, mediaType, say) => {
  const byJob = (jobs) =>
    [
      ...new Set(
        (details?.credits?.crew || [])
          .filter((each) => jobs.includes(each.job))
          .map((each) => each.name),
      ),
    ]
      .slice(0, 3)
      .join(", ");
  const lines =
    mediaType === "tv"
      ? [
          [
            say("createdBy"),
            (details?.created_by || [])
              .map((each) => each.name)
              .slice(0, 3)
              .join(", "),
          ],
        ]
      : [
          [say("director"), byJob(["Director"])],
          [say("writer"), byJob(["Screenplay", "Writer"])],
        ];
  return lines.filter(([, names]) => names);
};

const Labelled = ({ label, value }) => (
  <>
    <span class="tm-label">{label}</span> {value}
  </>
);

const Picture = ({ src, name }) => (
  <>
    <span class="tm-initial" aria-hidden="true">
      {(name || "?").trim().charAt(0).toUpperCase()}
    </span>
    {src ? (
      <img class="degoog-card-photo" src={src} alt="" loading="lazy" />
    ) : null}
  </>
);

const Poster = ({ path }) => {
  const src = _image(path);
  if (!src) return null;
  return (
    <div class="tm-poster">
      <img src={src} alt="" loading="lazy" />
    </div>
  );
};

const Title = ({ href, children }) => (
  <a class="tm-title-link" href={href} target="_blank" rel="noopener">
    <h3 class="tm-title">{children}</h3>
  </a>
);

const Cast = ({ cast, label }) => (
  <Grid scroll label={label} class="tm-cast">
    {cast.slice(0, MAX_CAST).map((each) => {
      const name = each.name || "";
      const character = each.character || each.roles?.[0]?.character || "";
      return (
        <Card
          class="tm-person"
          title={name}
          href={name && each.id ? `${SITE}/person/${each.id}` : undefined}
          image={<Picture src={_image(each.profile_path)} name={name} />}
        >
          {character ? <p class="tm-character">{character}</p> : null}
        </Card>
      );
    })}
  </Grid>
);

const Films = ({ films, label }) => (
  <Grid scroll label={label} class="tm-films">
    {films.map((film) => {
      const name = film.title || film.name || "";
      return (
        <Card
          class="tm-film"
          title={name}
          href={name ? `${SITE}/${film.media_type}/${film.id}` : undefined}
          image={<Picture src={_image(film.poster_path)} name={name} />}
        >
          <small>
            {(film.release_date || film.first_air_date || "").slice(0, 4)}
          </small>
        </Card>
      );
    })}
  </Grid>
);

const Counted = ({ title, count }) => (
  <>
    <span>{title}</span>
    <small class="tm-count">{count}</small>
  </>
);

const Seasons = ({ details, id, say }) => {
  const seasons = (details?.seasons || []).filter(
    (season) => season.season_number > 0,
  );
  if (!seasons.length) return null;
  return (
    <Accordion
      class="tm-seasons"
      title={
        <Counted
          title={say("seasonsHeading")}
          count={_counted(seasons.length, "season", "seasons", say)}
        />
      }
    >
      {seasons.map((season) => {
        const episodes = season.episode_count || 0;
        const poster = _image(season.poster_path, "w92");
        return (
          <Accordion
            title={
              <Counted
                title={
                  season.name ||
                  `${say("seasonNumber")} ${season.season_number}`
                }
                count={_joined([
                  (season.air_date || "").slice(0, 4),
                  _counted(episodes, "episode", "episodes", say),
                ])}
              />
            }
          >
            <div class="tm-season">
              {poster ? (
                <img
                  class="tm-season-poster"
                  src={poster}
                  alt=""
                  loading="lazy"
                />
              ) : null}
              <div class="tm-season-info">
                {season.overview ? (
                  <p class="tm-season-overview">{season.overview}</p>
                ) : null}
                <a
                  class="tm-season-link"
                  href={`${SITE}/tv/${id}/season/${season.season_number}`}
                  target="_blank"
                  rel="noopener"
                >
                  {say("viewEpisodes")}
                </a>
              </div>
            </div>
          </Accordion>
        );
      })}
    </Accordion>
  );
};

export const CastOnly = ({ found: { item, mediaType, cast }, say }) => (
  <>
    <div class="tm-hero tm-hero--compact">
      <Poster path={item.poster_path} />
      <div class="tm-text">
        <div class="tm-meta">
          {_joined([_typeName(mediaType, say), _yearOf(item)])}
        </div>
        <Title href={`${SITE}/${mediaType}/${item.id}`}>
          {item.title || item.name || ""}
        </Title>
      </div>
    </div>
    {cast.length ? (
      <>
        <h4 class="tm-heading">{_castHeading(mediaType, say)}</h4>
        <Cast cast={cast} label={_castHeading(mediaType, say)} />
      </>
    ) : null}
  </>
);

export const Person = ({
  found: { person, info, department, films },
  term,
  withBio,
  locale,
  dates,
  say,
}) => {
  const name = (
    <Title href={`${SITE}/person/${person.id}`}>{person.name || term}</Title>
  );
  const filmography = (
    <>
      <h4 class="tm-heading">{say("filmography")}</h4>
      <Films films={films} label={say("filmography")} />
    </>
  );
  if (!withBio) {
    return (
      <>
        {name}
        {filmography}
      </>
    );
  }

  const date = (iso) =>
    new Intl.DateTimeFormat(dates, {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(new Date(iso));
  const life = [
    info?.birthday && (
      <Labelled
        label={say("born")}
        value={[date(info.birthday), info.place_of_birth]
          .filter(Boolean)
          .join(", ")}
      />
    ),
    info?.deathday && (
      <Labelled label={say("died")} value={date(info.deathday)} />
    ),
  ].filter(Boolean);
  const bio = _localized(info, "biography", locale);

  return (
    <>
      <div class="tm-hero">
        <Poster path={info?.profile_path || person.profile_path} />
        <div class="tm-text">
          <div class="tm-meta">{department}</div>
          {name}
          {life.length ? <div class="tm-crew">{_joined(life)}</div> : null}
        </div>
      </div>
      {bio ? <p class="tm-plot tm-bio">{bio}</p> : null}
      {filmography}
    </>
  );
};

const Collection = ({ details, collection, itemId }) => {
  const ref = details?.belongs_to_collection;
  if (!ref?.id) return null;
  const name = collection?.name || ref.name || "";
  const parts = [...(collection?.parts || [])].sort((a, b) =>
    (a.release_date || "9999").localeCompare(b.release_date || "9999"),
  );
  const place = parts.findIndex((part) => part.id === itemId) + 1;
  return (
    <a
      class="tm-collection"
      href={`${SITE}/collection/${ref.id}`}
      target="_blank"
      rel="noopener"
    >
      {place ? `${name} (${place}/${parts.length})` : name}
    </a>
  );
};

const TitlePanel = ({
  found: { item, details, cast, mediaType, collection },
  shown,
  locale,
  say,
}) => {
  const title =
    item.title || item.name || details?.title || details?.name || "";
  const original =
    item.original_title ||
    item.original_name ||
    details?.original_title ||
    details?.original_name ||
    "";
  const status =
    details?.status && details.status !== "Released" ? details.status : "";
  const extra = shown.details
    ? [
        _certification(details, mediaType, locale.region),
        _length(details, mediaType, say),
        status,
        (details?.genres || []).map((genre) => genre.name).join(", "),
      ]
    : [];
  const tagline = shown.details ? _localized(details, "tagline", locale) : "";
  const crew = shown.crew ? _crew(details, mediaType, say) : [];
  const plot = _localized(details, "overview", locale);

  return (
    <>
      <div class="tm-hero">
        <Poster path={item.poster_path || details?.poster_path} />
        <div class="tm-text">
          <div class="tm-meta">
            {_joined([
              _typeName(mediaType, say),
              _yearOf(item, details),
              ...extra,
            ])}
          </div>
          <Title href={`${SITE}/${mediaType}/${item.id}`}>{title}</Title>
          {shown.details && original && original !== title ? (
            <div class="tm-original">{original}</div>
          ) : null}
          {tagline ? <p class="tm-tagline">{tagline}</p> : null}
          {crew.length ? (
            <div class="tm-crew">
              {_joined(
                crew.map(([label, names]) => (
                  <Labelled label={label} value={names} />
                )),
              )}
            </div>
          ) : null}
          {shown.collection ? (
            <Collection
              details={details}
              collection={collection}
              itemId={item.id}
            />
          ) : null}
        </div>
      </div>
      {plot ? <p class="tm-plot">{plot}</p> : null}
      {cast.length ? (
        <Accordion
          open
          title={
            <Counted
              title={_castHeading(mediaType, say)}
              count={_counted(cast.length, "person", "people", say)}
            />
          }
        >
          <Cast cast={cast} label={_castHeading(mediaType, say)} />
        </Accordion>
      ) : null}
      {mediaType === "tv" ? (
        <Seasons details={details} id={item.id} say={say} />
      ) : null}
    </>
  );
};

const _tabLabel = ({ item, mediaType }, say) => {
  const title = item.title || item.name || "";
  const type = say(mediaType === "tv" ? "tv" : "movie");
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);
  return year ? `${title} (${type}, ${year})` : `${title} (${type})`;
};

export const Titles = ({ found, shown, locale, say }) => {
  const panel = (each) => (
    <TitlePanel found={each} shown={shown} locale={locale} say={say} />
  );
  if (found.length === 1) return panel(found[0]);
  return (
    <Tabs
      label={say("matches")}
      tabs={found.map((each) => ({
        label: _tabLabel(each, say),
        content: panel(each),
      }))}
    />
  );
};
