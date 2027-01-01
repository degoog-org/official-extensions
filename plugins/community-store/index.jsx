import { Notice, extension } from "degoog";
import { readAsked } from "./asked.client.js";
import { loadCatalog } from "./catalog.ts";
import Home from "./home.client.jsx";
import { PageOf } from "./page-of.client.jsx";
import { readmeOf } from "./readme.ts";
import { newsOf, pageOf, shelvesFor } from "./shelves.ts";
import Shop from "./shop.client.jsx";
import { View } from "./view.client.jsx";

const HOME_NEWS = 12;
const MOST_ASKED = 300;
const MOST_PAGES = 100;

const _pageNumber = (text) =>
  Math.min(MOST_PAGES, Math.max(1, Number.parseInt(text, 10) || 1));

const _pageOf = async (id, catalog, ctx) => {
  const item = catalog.items.find((each) => each.id === id.toLowerCase());
  return item
    ? { item: pageOf(item, catalog, ctx), readme: await readmeOf(item, ctx) }
    : null;
};

const _unreachable = () =>
  Response.json({ error: "The catalog can't be reached" }, { status: 502 });

const _withCatalog = (answer) => async (_request, ctx) => {
  try {
    return Response.json(await answer(await loadCatalog(ctx), ctx));
  } catch {
    return _unreachable();
  }
};

const _asked = (text = "") => readAsked(text.slice(0, MOST_ASKED));

const _shown = (page, data, ctx) => {
  if (ctx.nojs) return page ? <PageOf {...page} /> : <View data={data} />;
  return <Shop page={page} data={data} admin={ctx.authenticated} />;
};

export default extension({
  name: "Community store",
  description:
    "Browse every extension the community has made with !community. Signed in to Settings, you can install, update and remove them right there.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "home",
      label: "New and updated extensions on the home page",
      type: "toggle",
      default: false,
      description:
        "The newest one from each store, in a row below the search bar.",
    },
  ],
  command: {
    trigger: "community-store",
    aliases: ["community"],
    wide: true,
    execute: async (args, ctx) => {
      const { t } = ctx;
      try {
        const catalog = await loadCatalog(ctx);
        const page = await _pageOf(args.trim(), catalog, ctx);
        const data = page ? null : shelvesFor(catalog, _asked(args), 1, ctx);
        return {
          title: page?.item.name ?? t("title"),
          html: _shown(page, data, ctx),
        };
      } catch (err) {
        console.warn(`[community-store] ${err.message}`);
        return <Notice variant="error">{t("unreachable")}</Notice>;
      }
    },
  },
  slot: {
    position: "home",
    wide: true,
    execute: (_query, { settings, apiBase }) =>
      settings.home ? (
        <Home search={`${apiBase.split("/api/plugin/")[0]}/search`} />
      ) : null,
  },
  routes: [
    {
      method: "get",
      path: "/shelves",
      doc: {
        summary: "api.shelves.summary",
        query: {
          type: "object",
          properties: {
            asked: { type: "string", description: "api.shelves.asked" },
            page: { type: "integer", minimum: 1, maximum: MOST_PAGES },
          },
        },
      },
      handler: _withCatalog((catalog, ctx) =>
        shelvesFor(
          catalog,
          _asked(ctx.query.asked),
          _pageNumber(ctx.query.page),
          ctx,
        ),
      ),
    },
    {
      method: "get",
      path: "/page",
      doc: {
        summary: "api.page.summary",
        query: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", description: "api.page.id" } },
        },
      },
      handler: _withCatalog(
        async (catalog, ctx) =>
          (await _pageOf(ctx.query.id ?? "", catalog, ctx)) ?? {},
      ),
    },
    {
      method: "get",
      path: "/news",
      doc: { summary: "api.news.summary" },
      handler: _withCatalog((catalog, ctx) => newsOf(catalog, ctx, HOME_NEWS)),
    },
  ],
});
