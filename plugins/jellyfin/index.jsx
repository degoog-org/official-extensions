import { Notice, extension } from "degoog";
import {
  PER_PAGE,
  episodeQuery,
  exactFirst,
  findEpisodes,
  findItems,
  toResult,
  withSeasons,
} from "./library.ts";

const AUTH_METHODS = ["auto", "modern", "legacy"];
const LEGACY_HEADER = "X-Emby-Token";
const JELLYFIN_SITE = "https://jellyfin.org";

let _server = "";
const _authHeaders = ({ apiKey, authMethod, headerName }) => {
  const modern = { Authorization: `MediaBrowser Token="${apiKey}"` };
  const legacy = { [headerName || LEGACY_HEADER]: apiKey };
  if (authMethod === "modern") return modern;
  if (authMethod === "legacy") return legacy;
  return { ...legacy, ...modern };
};

const NotConfigured = (_props, { t, apiBase }) => (
  <p>
    {t("messages.notConfigured")}{" "}
    <a href={`${apiBase.split("/api/plugin/")[0]}/settings`}>
      {t("messages.settingsLink")}
    </a>
    .
  </p>
);

const Usage = (_props, { t }) => (
  <p>
    {t("messages.usage")} <code>!jellyfin &lt;search term&gt;</code>
  </p>
);

const NoResults = ({ term }, { t }) => (
  <Notice>
    {t("messages.noResults")} <strong>{term}</strong>.
  </Notice>
);

const Failed = (_props, { t }) => (
  <Notice variant="error">{t("messages.failed")}</Notice>
);

const _found = (items, term, count, ctx) => {
  const { url, thumbHeight = 400, previewHeight = 1600 } = ctx.settings;
  const look = {
    server: url,
    favicon: ctx.signFaviconUrl(JELLYFIN_SITE) || undefined,
    thumbHeight,
    previewHeight,
    t: ctx.t,
  };
  return {
    title: ctx.t("messages.resultsTitle", { term, count }),
    html: "",
    results: items.map((item) => toResult(item, look)),
  };
};

const _search = async (term, ctx) => {
  const { url } = ctx.settings;
  const headers = _authHeaders(ctx.settings);
  const ask = (path) => ctx.fetch(`${url}${path}`, { proxy: false, headers });
  const startIndex = (ctx.page - 1) * PER_PAGE;

  const wanted = episodeQuery(term);
  if (wanted) {
    const episodes = await findEpisodes(ask, wanted, startIndex);
    if (episodes.length) return _found(episodes, term, episodes.length, ctx);
  }

  const { items, total } = await findItems(ask, term, startIndex, ctx.t);
  if (!items.length) return { html: <NoResults term={term} /> };
  const ordered = await withSeasons(ask, exactFirst(items, term));
  return {
    ..._found(ordered, term, total, ctx),
    totalPages: Math.ceil(total / PER_PAGE),
  };
};

const _answer = async (term, ctx) => {
  if (!ctx.settings.url || !ctx.settings.apiKey)
    return { html: <NotConfigured /> };
  if (!term) return { html: <Usage /> };
  try {
    return await _search(term, ctx);
  } catch {
    return { html: <Failed /> };
  }
};

export default extension({
  name: "Jellyfin",
  description: "Search your Jellyfin media library.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "url",
      label: "Jellyfin URL",
      type: "url",
      required: true,
      placeholder: "https://your-jellyfin-server.com",
      description: "The base URL of your Jellyfin server.",
    },
    {
      key: "apiKey",
      label: "API key",
      type: "password",
      secret: true,
      required: true,
      placeholder: "Your Jellyfin API key",
      description: "Create one in Jellyfin under Dashboard > API Keys.",
    },
    {
      key: "authMethod",
      label: "Auth method",
      type: "select",
      default: "auto",
      options: AUTH_METHODS,
      optionLabels: [
        "Automatic, sends both",
        "Modern only, Authorization header",
        "Legacy only, the header below",
      ],
      description:
        "Newer Jellyfin servers only accept the Authorization header. Automatic sends both, so it works with old and new servers.",
    },
    {
      key: "headerName",
      label: "Legacy auth header",
      type: "text",
      default: LEGACY_HEADER,
      placeholder: LEGACY_HEADER,
      advanced: true,
      description:
        "The header the legacy method sends. Only change it if your server expects a different one.",
      visibleWhen: { key: "authMethod", equals: ["auto", "legacy"] },
    },
    {
      key: "thumbHeight",
      label: "Thumbnail height in pixels",
      type: "number",
      min: "50",
      max: "4000",
      default: "400",
      advanced: true,
      description: "Jellyfin resizes result thumbnails to this height.",
    },
    {
      key: "previewHeight",
      label: "Preview image height in pixels",
      type: "number",
      min: "50",
      max: "4000",
      default: "1600",
      advanced: true,
      description:
        "Jellyfin resizes the image in the preview panel to this height.",
    },
    {
      key: "searchType",
      label: "Show results on",
      type: "select",
      default: "web",
      options: ["web"],
      optionsFrom: { dependsOn: [], refreshLabel: "Load tabs", auto: true },
      description: "The results tab !jellyfin opens on.",
    },
  ],
  configure: (settings) => {
    _server = settings.url || "";
  },
  getFieldOptions: async (key, _values, _signal, { searchTypes, t }) => {
    if (key !== "searchType") return { options: [] };
    const types = (await searchTypes?.()) ?? ["web"];
    return {
      options: types.map((type) => ({
        value: type,
        label: type.charAt(0).toUpperCase() + type.slice(1),
      })),
      notice: t("notices.tabs", { count: types.length }),
    };
  },
  command: {
    trigger: "jellyfin",
    aliases: ["jf"],
    isConfigured: () => !!_server,
    execute: async (args, ctx) => {
      const answer = await _answer(args.trim(), ctx);
      const { searchType } = ctx.settings;
      return searchType && searchType !== "web"
        ? { ...answer, searchType }
        : answer;
    },
  },
});
