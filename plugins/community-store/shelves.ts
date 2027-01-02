import { KINDS, type Catalog, type Item, type Store } from "./catalog.ts";
import { isFront, isGrouped, sameType } from "./asked.client.js";

const PER_PAGE = 24;
const NEWS = 4;
const DAY = 24 * 3600_000;
const BEST_LEADS = ["theme", "plugin"];
const PREVIEW = 8;
const SHORT_TEXT = 180;

export interface Asked {
  kind: string;
  type: string;
  stores: string[];
  sort: string;
  words: string;
}

const _newest = (field: "addedAt" | "updatedAt") => (a: Item, b: Item) =>
  b[field].localeCompare(a[field]);

const _sorted = (items: Item[], sort: string): Item[] => {
  if (sort === "name") return items;
  return [...items].sort(_newest(sort === "added" ? "addedAt" : "updatedAt"));
};

const _isNew = ({ addedAt, updatedAt }: Item): boolean =>
  Date.parse(updatedAt) - Date.parse(addedAt) < DAY;

const _matches = (item: Item, words: string): boolean => {
  const text = [
    item.name,
    item.text,
    item.author.name,
    item.store.name,
    item.path,
    ...item.types,
  ]
    .join("\n")
    .toLowerCase();
  return words
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
};

const _brings = (item: Item, stores: Store[]) => {
  const others = item.brings.map((url) => {
    const store = stores.find((each) =>
      url.toLowerCase().startsWith(`${each.url.toLowerCase()}/`),
    );
    return store
      ? { name: store.name, git: store.git }
      : { name: new URL(url).host, git: url };
  });
  return others.filter(
    ({ git }, place) =>
      git !== item.store.git &&
      others.findIndex((each) => each.git === git) === place,
  );
};

export const cardOf = (item: Item, { stores }: Catalog, ctx) => ({
  id: item.id,
  kind: item.kind,
  path: item.path,
  name: item.name,
  text: item.text.slice(0, SHORT_TEXT),
  version: item.version,
  by: item.author.name || item.store.author.name,
  storeId: item.store.id,
  storeName: item.store.name,
  storeImage: item.store.image ? ctx.signProxyUrl(item.store.image) : "",
  types: item.types,
  git: item.store.git,
  brings: item.brings.length ? _brings(item, stores) : [],
  keys: item.keys,
  picture: item.shots[0] ? ctx.signProxyUrl(item.shots[0]) : "",
  addedAt: item.addedAt,
  updatedAt: item.updatedAt,
  isNew: _isNew(item),
});

export const pageOf = (item: Item, catalog: Catalog, ctx) => ({
  ...cardOf(item, catalog, ctx),
  text: item.text,
  shots: item.shots.map((shot) => ctx.signProxyUrl(shot)),
  source: item.source,
  needs: item.needs,
});

export const storeOf = (store: Store, ctx) => ({
  id: store.id,
  name: store.name,
  text: store.text,
  by: store.author.name,
  url: store.url,
  git: store.git,
  address: store.address,
  image: store.image ? ctx.signProxyUrl(store.image) : "",
});

const _leads = (a: Item, b: Item): number =>
  Number(Boolean(b.shots.length)) - Number(Boolean(a.shots.length)) ||
  Number(BEST_LEADS.includes(b.kind)) - Number(BEST_LEADS.includes(a.kind)) ||
  _newest("updatedAt")(a, b);

export const newsOf = (catalog: Catalog, ctx, most = NEWS) => {
  const latest = new Map<string, Item[]>();
  for (const item of _sorted(catalog.items, "updated")) {
    const day = latest.get(item.store.id);
    if (!day) latest.set(item.store.id, [item]);
    else if (day[0].updatedAt.slice(0, 10) === item.updatedAt.slice(0, 10))
      day.push(item);
  }
  return [...latest.values()]
    .slice(0, most)
    .map((day) => cardOf([...day].sort(_leads)[0], catalog, ctx));
};

const _counts = (items: Item[]) =>
  KINDS.map((kind) => ({
    kind,
    count: items.filter((item) => item.kind === kind).length,
  }));

const _types = (items: Item[]) => {
  const counts = new Map<string, number>();
  for (const type of items.flatMap((item) => item.types))
    counts.set(type, (counts.get(type) ?? 0) + 1);
  return [...counts]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
};

const _groups = (
  catalog: Catalog,
  items: Item[],
  news: { id: string }[],
  ctx,
) =>
  KINDS.map((kind) => {
    const own = items.filter((item) => item.kind === kind);
    return {
      kind,
      count: own.length,
      items: own
        .filter(({ id }) => !news.some((each) => each.id === id))
        .slice(0, PREVIEW)
        .map((item) => cardOf(item, catalog, ctx)),
    };
  }).filter(({ items }) => items.length > 0);

const _storesFor = (stores: Store[], items: Item[], ctx) =>
  stores.map((store) => ({
    ...storeOf(store, ctx),
    found: items.filter((item) => item.store === store).length,
    hasTwin: stores.some(
      ({ id, name }) => id !== store.id && name === store.name,
    ),
  }));

export const shelvesFor = (
  catalog: Catalog,
  asked: Asked,
  page: number,
  ctx,
) => {
  const matching = asked.words
    ? catalog.items.filter((item) => _matches(item, asked.words))
    : catalog.items;
  const inStores = asked.stores.length
    ? matching.filter((item) => asked.stores.includes(item.store.id))
    : matching;
  const shared = {
    asked,
    total: inStores.length,
    counts: _counts(inStores),
    stores: _storesFor(catalog.stores, matching, ctx),
  };
  const sorted = _sorted(inStores, asked.sort);
  if (isGrouped(asked)) {
    const news = isFront(asked) ? newsOf(catalog, ctx) : [];
    return { ...shared, news, groups: _groups(catalog, sorted, news, ctx) };
  }
  const ofKind = asked.kind
    ? sorted.filter((item) => item.kind === asked.kind)
    : sorted;
  const list = asked.type
    ? ofKind.filter((item) =>
        item.types.some((type) => sameType(type, asked.type)),
      )
    : ofKind;
  const end = page * PER_PAGE;
  return {
    ...shared,
    types: asked.kind ? _types(ofKind) : [],
    found: list.length,
    list: list
      .slice(end - PER_PAGE, end)
      .map((item) => cardOf(item, catalog, ctx)),
    page,
    hasMore: list.length > end,
  };
};
