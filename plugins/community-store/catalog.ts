const CATALOG_URL =
  "https://degoog-org.github.io/community-extensions/data/catalog.json";
const CATALOG_VERSION = 1;
const HOUR = 3600_000;
const KEPT_FOR = 30 * 24 * HOUR;
const PATIENCE = 15_000;
const RETRY_AFTER = 5 * 60_000;
const MOST_SHOTS = 12;

export const KINDS = [
  "plugin",
  "theme",
  "engine",
  "transport",
  "autocomplete",
  "favicon",
  "shortcut",
];

export interface Person {
  name: string;
  url: string;
}

export interface Store {
  id: string;
  name: string;
  text: string;
  author: Person;
  image: string;
  official: boolean;
  url: string;
  git: string;
  address: string;
  count: number;
}

export interface Item {
  id: string;
  store: Store;
  kind: string;
  path: string;
  name: string;
  text: string;
  version: string;
  author: Person;
  types: string[];
  shots: string[];
  readme: string;
  source: string;
  needs: string;
  brings: string[];
  keys: string[];
  addedAt: string;
  updatedAt: string;
}

export interface Catalog {
  stores: Store[];
  items: Item[];
}

type Loose = Record<string, unknown>;

let pending: Promise<Catalog> | null = null;
let retryAt = 0;

const _loose = (value: unknown): Loose =>
  value && typeof value === "object" ? (value as Loose) : {};

const _list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

const _text = (value: unknown, most = 200): string =>
  typeof value === "string" ? value.trim().slice(0, most) : "";

const _plain = (value: unknown, most: number): string =>
  _text(value, 2 * most)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`]+/g, "")
    .slice(0, most);

export const webAddress = (value: unknown, base?: string): string => {
  const url = typeof value === "string" ? URL.parse(value, base) : null;
  return url && /^https?:$/.test(url.protocol) ? url.href : "";
};

const _gitAddress = (value: unknown): string => {
  const url = URL.parse(webAddress(value));
  const isPlain = url?.protocol === "https:" && !url.username && !url.password;
  return isPlain ? url.href : "";
};

const _date = (value: unknown): string => {
  const date = new Date(_text(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
};

const _person = (value: unknown): Person => {
  const { name, url } = _loose(value);
  return { name: _text(name, 60), url: webAddress(url) };
};

const _keys = (value: unknown): string[] => {
  const { binding, kind } = _loose(value);
  const { key, ctrl, meta, alt, shift } = _loose(binding);
  const pressed = [
    ctrl && "Ctrl",
    meta && "Cmd",
    alt && "Alt",
    shift && "Shift",
    kind === "numeric" ? "1-9" : _text(key, 20).replace(/^Arrow/, ""),
  ];
  return pressed.filter((each): each is string => Boolean(each));
};

const _store = (value: unknown): Store => {
  const raw = _loose(value);
  return {
    id: _text(raw.id).toLowerCase(),
    name: _text(raw.name, 80),
    text: _plain(raw.description, 400),
    author: _person(raw.author),
    image: webAddress(raw.image),
    official: raw.official === true,
    url: webAddress(raw.webUrl),
    git: _gitAddress(raw.gitUrl),
    address: _text(raw.displayUrl),
    count: 0,
  };
};

const _item = (value: unknown, stores: Map<string, Store>): Item | null => {
  const raw = _loose(value);
  const store = stores.get(_text(raw.repoId).toLowerCase());
  const kind = _text(raw.kind);
  const path = _text(raw.path);
  const name = _text(raw.name, 80);
  if (!store || !KINDS.includes(kind) || !path || !name) return null;
  if (path.split("/").includes("..")) return null;
  store.count += 1;
  return {
    id: _text(raw.id, 300).toLowerCase(),
    store,
    kind,
    path,
    name,
    text: _plain(raw.description, 600),
    version: _text(raw.version, 20),
    author: _person(raw.author),
    types: _list(raw.subtypes)
      .map((each) => _text(each, 40))
      .filter(Boolean),
    shots: _list(raw.screenshots)
      .map((each) => webAddress(each))
      .filter(Boolean)
      .slice(0, MOST_SHOTS),
    readme: webAddress(raw.readme),
    source: webAddress(raw.source),
    needs: _text(raw.minDegoogVersion, 20),
    brings: _list(raw.dependencies)
      .map((each) => webAddress(each))
      .filter(Boolean),
    keys: _keys(raw.shortcut),
    addedAt: _date(raw.addedAt),
    updatedAt: [_date(raw.addedAt), _date(raw.updatedAt)].sort()[1],
  };
};

const _byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

const _clean = (data: unknown): Catalog => {
  const { version, repos, items } = _loose(data);
  if (version !== CATALOG_VERSION)
    throw new Error("the catalog has a version this plugin can't read");
  const stores = _list(repos)
    .map(_store)
    .filter(({ id, name }) => id && name);
  const byId = new Map(stores.map((store) => [store.id, store]));
  return {
    items: _list(items)
      .map((each) => _item(each, byId))
      .filter((each): each is Item => each !== null)
      .sort(_byName),
    stores: stores.sort(
      (a, b) => Number(b.official) - Number(a.official) || _byName(a, b),
    ),
  };
};

const _download = async (ctx): Promise<unknown> => {
  const response = await ctx.fetch(CATALOG_URL, {
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (!response.ok) throw new Error(`the catalog answered ${response.status}`);
  return response.json();
};

const _load = async (ctx): Promise<Catalog> => {
  const cache = ctx.useCache("catalog", KEPT_FOR);
  const kept = await cache.get("all");
  const freshUntil = Math.max((kept?.at ?? 0) + HOUR, retryAt);
  if (kept && Date.now() < freshUntil) return _clean(kept.data);
  try {
    const data = await _download(ctx);
    const catalog = _clean(data);
    await cache.set("all", { at: Date.now(), data });
    return catalog;
  } catch (err) {
    console.warn(`[community-store] ${err.message}`);
    if (!kept) throw err;
    retryAt = Date.now() + RETRY_AFTER;
    return _clean(kept.data);
  }
};

export const loadCatalog = (ctx): Promise<Catalog> => {
  pending ??= _load(ctx).finally(() => {
    pending = null;
  });
  return pending;
};
