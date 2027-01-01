export const PER_PAGE = 25;

const FIELDS =
  "Overview,People,SeriesName,SeasonName,IndexNumber,ParentIndexNumber,ImageTags,ProductionYear";
const TYPES = "Movie,Series,Episode,Audio,MusicAlbum,MusicArtist,Season";
const OVERVIEW_LENGTH = 280;

const EPISODE_PATTERNS = [
  /^(.+?)\s+s(\d+)\s*e(\d+)$/i,
  /^(.+?)\s+season\s+(\d+)\s+episode\s+(\d+)$/i,
  /^(.+?)\s+season\s+(\d+)\s+ep\.?\s+(\d+)$/i,
  /^(.+?)\s+(\d+)x(\d+)$/i,
];

const SEASON_PATTERNS = [/^(.+?)\s+season\s+(\d+)$/i, /^(.+?)\s+s(\d+)$/i];

const _json = async (ask, path) => (await ask(path)).json();

const _unique = (items, id = (item) => item.Id) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = String(id(item) || "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const _variants = (term) => {
  const variants = [term];
  if (term.includes("-")) variants.push(term.replace(/-/g, " "));
  else if (/\w\s+\w/.test(term)) variants.push(term.replace(/\s+/g, "-"));
  if (term.includes(".")) variants.push(term.replace(/\./g, " "));
  if (term.includes("'")) variants.push(term.replace(/'/g, ""));
  return [...new Set(variants)];
};

export const episodeQuery = (term) => {
  for (const pattern of [...EPISODE_PATTERNS, ...SEASON_PATTERNS]) {
    const match = term.match(pattern);
    if (!match) continue;
    return {
      series: match[1].trim(),
      season: parseInt(match[2], 10),
      episode: match[3] ? parseInt(match[3], 10) : null,
    };
  }
  return null;
};

export const findEpisodes = async (
  ask,
  { series, season, episode },
  startIndex,
) => {
  const found = await Promise.all(
    _variants(series).map((variant) =>
      _json(
        ask,
        `/Items?SearchTerm=${encodeURIComponent(variant)}&Recursive=true&Limit=10&Fields=ImageTags&IncludeItemTypes=Series`,
      ),
    ),
  );
  const shows = _unique(found.flatMap((data) => data.Items || []));
  const listed = await Promise.all(
    shows.map((show) =>
      _json(
        ask,
        `/Shows/${show.Id}/Episodes?Fields=${FIELDS}&Limit=${PER_PAGE}&StartIndex=${startIndex}&Season=${season}`,
      ),
    ),
  );
  const episodes = listed.flatMap((data) => data.Items || []);
  return episode === null
    ? episodes
    : episodes.filter((item) => item.IndexNumber === episode);
};

const _fromHint = (hint) => ({
  Id: hint.ItemId,
  Name: hint.Name,
  Type: hint.Type,
  ProductionYear: hint.ProductionYear,
  Overview: hint.Overview || "",
  SeriesName: hint.Series || "",
  ImageTags: hint.PrimaryImageTag ? { Primary: hint.PrimaryImageTag } : {},
});

const _matchedPeople = (item, term, t) =>
  (item.People || [])
    .filter((person) =>
      String(person.Name || "")
        .toLowerCase()
        .includes(term.toLowerCase()),
    )
    .map(
      (person) =>
        `${person.Name} (${person.Type || person.Role || t("messages.cast")})`,
    )
    .slice(0, 3);

const _byPeople = async (ask, term, t) => {
  const { Items: people = [] } = await _json(
    ask,
    `/Persons?searchTerm=${encodeURIComponent(term)}&Limit=5&Fields=Overview,PrimaryImageAspectRatio`,
  );
  if (!people.length) return [];
  const ids = people.map((person) => person.Id).join(",");
  const { Items: items = [] } = await _json(
    ask,
    `/Items?PersonIds=${ids}&Recursive=true&Limit=30&Fields=${FIELDS}&IncludeItemTypes=Movie,Series`,
  );
  return items.map((item) => ({
    ...item,
    MatchedPeople: _matchedPeople(item, term, t),
  }));
};

export const findItems = async (ask, term, startIndex, t) => {
  const paging = `Limit=${PER_PAGE}&StartIndex=${startIndex}`;
  const variants = _variants(term).map(encodeURIComponent);
  const [searched, hinted, credited] = await Promise.all([
    Promise.all(
      variants.map((variant) =>
        _json(
          ask,
          `/Items?SearchTerm=${variant}&Recursive=true&${paging}&Fields=${FIELDS}&IncludeItemTypes=${TYPES}`,
        ),
      ),
    ),
    Promise.all(
      variants.map((variant) =>
        _json(
          ask,
          `/Search/Hints?searchTerm=${variant}&${paging}&IncludeItemTypes=${TYPES}`,
        ),
      ),
    ),
    _byPeople(ask, term, t),
  ]);
  const items = _unique([
    ...searched.flatMap((data) => data.Items || []),
    ...hinted.flatMap((data) => data.SearchHints || []).map(_fromHint),
    ...credited,
  ]);
  const total = Math.max(
    0,
    ...searched.map((data) => data.TotalRecordCount || 0),
  );
  return { items, total: total || items.length };
};

const _normalised = (title) =>
  String(title || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export const exactFirst = (items, term) => {
  const wanted = _normalised(term);
  const isExact = (item) => _normalised(item.Name) === wanted;
  return [...items.filter(isExact), ...items.filter((item) => !isExact(item))];
};

export const withSeasons = async (ask, items) => {
  const present = new Set(items.map((item) => String(item.Id || "")));
  const seasons = await Promise.all(
    items.map((item) =>
      item.Type === "Series" && item.Id
        ? ask(`/Shows/${encodeURIComponent(item.Id)}/Seasons?Fields=${FIELDS}`)
            .then((response) => (response.ok ? response.json() : {}))
            .then((data) =>
              (data.Items || []).filter(
                (season) => season.Id && !present.has(String(season.Id)),
              ),
            )
            .catch(() => [])
        : [],
    ),
  );
  return items.flatMap((item, i) => [item, ...seasons[i]]);
};

const _episodeLabel = (
  { SeriesName, ParentIndexNumber: season, IndexNumber: episode },
  t,
) => {
  const pad = (n) => String(n).padStart(2, "0");
  const number =
    season != null && episode != null
      ? `S${pad(season)}E${pad(episode)}`
      : episode != null && t("messages.episode", { n: episode });
  return [SeriesName, number].filter(Boolean).join(" · ");
};

const _about = (item, t) => {
  const owner =
    item.Type === "Episode"
      ? _episodeLabel(item, t)
      : item.Type === "Season" && item.SeriesName;
  const overview = String(item.Overview || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, OVERVIEW_LENGTH);
  return [owner, overview].filter(Boolean).join(" · ");
};

const _image = (server, item, height) => {
  const own = item.ImageTags?.Primary;
  const tag = own || item.SeriesPrimaryImageTag;
  const owner = own ? item.Id : item.SeriesId;
  if (!tag || !owner) return undefined;
  return `${server}/Items/${encodeURIComponent(owner)}/Images/Primary?maxHeight=${height}&quality=90&tag=${encodeURIComponent(tag)}`;
};

export const toResult = (
  item,
  { server, favicon, thumbHeight, previewHeight, t },
) => {
  const year = item.ProductionYear ? ` (${item.ProductionYear})` : "";
  const people =
    item.MatchedPeople?.length &&
    t("messages.with", { people: item.MatchedPeople.join(", ") });
  const name =
    item.Type === "Season" && item.SeriesName
      ? `${item.SeriesName}: ${item.Name || ""}`
      : String(item.Name || "");
  return {
    title: `${name}${year}`,
    url: `${server}/web/index.html#!/details?id=${encodeURIComponent(item.Id)}`,
    snippet: [item.Type, people, _about(item, t)].filter(Boolean).join(" · "),
    source: "Jellyfin",
    favicon,
    thumbnail: _image(server, item, thumbHeight),
    imageUrl: _image(server, item, previewHeight),
  };
};
