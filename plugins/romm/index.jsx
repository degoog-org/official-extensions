import { Badge, Notice, Result, extension } from "degoog";
import { keepCover, thumbRoute } from "./thumbs.ts";

const PER_PAGE = 25;
const SUMMARY_LENGTH = 280;
const LOGO =
  "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons@refs/heads/main/svg/romm.svg";

let _ready = false;

const _config = ({ url, apiToken, username, password }) => ({
  url: String(url || "").replace(/\/+$/, ""),
  apiToken: String(apiToken || "")
    .trim()
    .replace(/^Bearer\s+/i, ""),
  username,
  password,
});

const _isReady = ({ url, apiToken, username, password }) =>
  !!url && (!!apiToken || (!!username && !!password));

const _authHeaders = ({ apiToken, username, password }) => ({
  Authorization: apiToken
    ? `Bearer ${apiToken}`
    : `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
});

const _host = (address) => {
  try {
    return new URL(address).hostname;
  } catch {
    return "";
  }
};

const _variants = (term) => {
  const variants = [term];
  if (term.includes("-")) variants.push(term.replace(/-/g, " "));
  else if (/\w\s+\w/.test(term)) variants.push(term.replace(/\s+/g, "-"));
  if (term.includes(".")) variants.push(term.replace(/\./g, " "));
  if (term.includes("'")) variants.push(term.replace(/'/g, ""));
  return [...new Set(variants)];
};

const _findRoms = async (term, offset, config, fetch) => {
  const roms = new Map();
  let total = 0;
  let answered = false;
  for (const variant of _variants(term)) {
    const response = await fetch(
      `${config.url}/api/roms?search_term=${encodeURIComponent(variant)}&limit=${PER_PAGE}&offset=${offset}`,
      { proxy: false, headers: _authHeaders(config) },
    );
    if (!response.ok) continue;
    answered = true;
    const data = await response.json();
    total = Math.max(total, data.total || 0);
    for (const rom of data.items || []) {
      const id = String(rom.id ?? "");
      if (id && !roms.has(id)) roms.set(id, rom);
    }
  }
  return answered
    ? { roms: [...roms.values()], total: total || roms.size }
    : null;
};

const _coverAddress = (rom, server) => {
  const path = rom.path_cover_small || rom.path_cover_large;
  if (path) return `${server}${path.startsWith("/") ? "" : "/"}${path}`;
  return rom.url_cover?.trim() || "";
};

const _cover = async (rom, config, { fetch, apiBase }) => {
  const address = _coverAddress(rom, config.url);
  if (!address) return "";
  const own = _host(address) === _host(config.url);
  const id = await keepCover(fetch, address, {
    proxy: !own,
    headers: own ? _authHeaders(config) : {},
  });
  return id && `${apiBase}/thumb?id=${id}`;
};

const _platform = (rom) => rom.platform_display_name || rom.platform_slug || "";

const _snippet = (rom) => {
  const summary = String(rom.summary || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SUMMARY_LENGTH);
  return [
    _platform(rom),
    rom.regions?.join(", "),
    summary || String(rom.fs_name || "").trim(),
  ]
    .filter(Boolean)
    .join(" · ");
};

const NotConfigured = (_props, { t, apiBase }) => (
  <p>
    {t("messages.notConfiguredBefore")}{" "}
    <a href={`${apiBase.split("/api/plugin/")[0]}/settings`}>
      {t("messages.settingsLink")}
    </a>{" "}
    {t("messages.notConfiguredAfter")}
  </p>
);

const Usage = (_props, { t }) => (
  <p>
    {t("messages.usage")} <code>!romm &lt;search term&gt;</code>
  </p>
);

const NoResults = ({ term }, { t }) => (
  <Notice>{t("messages.noResults", { term })}</Notice>
);

const Failed = (_props, { t }) => (
  <Notice variant="error">{t("messages.failed")}</Notice>
);

const Rom = ({ rom, image, server }, { t }) => {
  const platform = _platform(rom) || "ROM";
  const host = _host(server);
  return (
    <Result
      title={String(
        rom.name || rom.fs_name_no_tags || rom.fs_name || t("messages.unknown"),
      )}
      url={`${server}/rom/${rom.id ?? rom.slug ?? ""}`}
      address={host ? `${host} · ${platform}` : server}
      snippet={_snippet(rom)}
      image={image}
      favicon={LOGO}
    >
      <Badge>{platform}</Badge>
      <Badge>RomM</Badge>
    </Result>
  );
};

const _search = async (term, config, ctx) => {
  const { t, page } = ctx;
  const found = await _findRoms(term, (page - 1) * PER_PAGE, config, ctx.fetch);
  if (!found) return { title: t("messages.title"), html: <Failed /> };
  const { roms, total } = found;
  if (!roms.length)
    return { title: t("messages.title"), html: <NoResults term={term} /> };

  const images = await Promise.all(roms.map((rom) => _cover(rom, config, ctx)));
  const pages = Math.ceil(total / PER_PAGE);
  const where = pages > 1 ? t("messages.page", { page, pages }) : "";
  return {
    title: `${t("messages.results", { term, count: total })}${where}`,
    html: roms.map((rom, i) => (
      <Rom rom={rom} image={images[i]} server={config.url} />
    )),
    totalPages: pages,
  };
};

export default extension({
  name: "RomM",
  description: "Search your RomM game library.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "url",
      label: "RomM URL",
      type: "url",
      required: true,
      placeholder: "https://your-romm-server.com",
      description: "The base URL of your RomM instance.",
    },
    {
      key: "apiToken",
      label: "API token",
      type: "password",
      secret: true,
      required: false,
      placeholder: "rmm_...",
      description:
        "A RomM client API token. Use it instead of a username and password when you can.",
    },
    {
      key: "username",
      label: "Username",
      type: "text",
      required: false,
      placeholder: "RomM login username",
      description: "Older login, only used when no API token is set.",
      visibleWhen: { key: "apiToken", equals: "" },
    },
    {
      key: "password",
      label: "Password",
      type: "password",
      secret: true,
      required: false,
      placeholder: "RomM login password",
      description: "Older login, only used when no API token is set.",
      visibleWhen: { key: "apiToken", equals: "" },
    },
  ],
  routes: [thumbRoute],
  configure: (settings) => {
    _ready = _isReady(_config(settings));
  },
  command: {
    trigger: "romm",
    aliases: ["rom"],
    isConfigured: () => _ready,
    execute: async (args, ctx) => {
      const config = _config(ctx.settings);
      const title = ctx.t("messages.title");
      if (!_isReady(config)) return { title, html: <NotConfigured /> };
      const term = args.trim();
      if (!term) return { title, html: <Usage /> };
      try {
        return await _search(term, config, ctx);
      } catch {
        return { title, html: <Failed /> };
      }
    },
  },
});
