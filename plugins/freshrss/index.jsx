import { Badge, extension } from "degoog";
import { ago } from "./ago.client.js";
import Feed from "./feed.client.jsx";
import { getArticles, markRead, shortAddress } from "./reader.ts";

const PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const SNIPPET_LENGTH = 200;

const _isOpenTo = ({ settings, authenticated }) => !settings.gateBehindAuth || authenticated;
const _isSetUp = ({ settings }) => Boolean(settings.instanceUrl && settings.username && settings.apiPassword);
const _onPage = (items, page, size = PAGE_SIZE) => items.slice((page - 1) * size, page * size);
const _wholeNumber = (text, usual, max = Infinity) =>
  Math.min(max, Math.max(1, Number.parseInt(text, 10) || usual));
const _shallNotPass = () => Response.json({ error: "You shall not pass!" }, { status: 401 });

const Article = ({ item }, { locale }) => (
  <div class="result-item">
    <div class="result-item-inner">
      <div class="result-body">
        <div class="result-url-row">
          {item.favicon && <img class="result-favicon" src={item.favicon} alt="" width="26" height="26" />}
          <cite class="result-cite">{shortAddress(item.url)}</cite>
        </div>
        <a class="result-title" href={item.url} target="_blank" rel="noopener">{item.title}</a>
        <p class="result-snippet">{item.snippet.slice(0, SNIPPET_LENGTH)}</p>
        <div class="result-engines">
          <Badge>{item.source}</Badge> <small>{ago(item.pubDate, locale)}</small>
        </div>
      </div>
      {item.thumbnail && (
        <div class="result-thumbnail-wrap">
          <img class="result-thumbnail-img" src={item.thumbnail} alt="" loading="lazy" />
        </div>
      )}
    </div>
  </div>
);

const ITEM_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", description: "freshrss-slot.api.item.id" },
    title: { type: "string" },
    url: { type: "string" },
    snippet: { type: "string" },
    source: { type: "string", description: "freshrss-slot.api.item.source" },
    thumbnail: { type: "string", description: "freshrss-slot.api.item.thumbnail" },
    favicon: { type: "string" },
    pubDate: { type: "string", format: "date-time", nullable: true },
  },
};

export default extension({
  name: "FreshRSS",
  description:
    "FreshRSS integration. Works the same way as the home rss plugin but uses the FreshRSS API instead.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "instanceUrl",
      label: "FreshRSS URL",
      type: "text",
      description: "Base URL of your FreshRSS instance (e.g. https://rss.example.com).",
      placeholder: "https://rss.example.com",
    },
    {
      key: "username",
      label: "Username",
      type: "text",
      description: "Your FreshRSS username.",
      placeholder: "admin",
    },
    {
      key: "apiPassword",
      label: "API Password",
      type: "password",
      secret: true,
      description: "Your FreshRSS API password. Check the plugin README for more info.",
      placeholder: "••••••••",
    },
    {
      key: "category",
      label: "Category",
      type: "text",
      description: "Filter by a FreshRSS category name. Leave empty to show all feeds.",
      placeholder: "Tech",
    },
    {
      key: "unreadOnly",
      label: "Unread only",
      type: "toggle",
      description: "Only show articles you have not read yet in FreshRSS.",
    },
    {
      key: "showOnDesktop",
      label: "Show on desktop",
      type: "toggle",
      description: "Display the feed on the home page on desktop too (horizontal scrolling).",
    },
    {
      key: "gateBehindAuth",
      label: "Gate behind auth",
      type: "toggle",
      default: false,
      description:
        "Only people signed in to Settings see your feed, on the home page and through the bang, and can mark articles as read.",
    },
  ],
  slot: {
    position: "home",
    wide: true,
    execute: (_query, ctx) => {
      if (!_isSetUp(ctx) || !_isOpenTo(ctx)) return null;
      const { showOnDesktop, unreadOnly } = ctx.settings;
      return <Feed onDesktop={showOnDesktop} unreadOnly={unreadOnly} locale={ctx.locale} />;
    },
  },
  command: {
    trigger: "freshrss",
    aliases: ["frss"],
    naturalLanguagePhrases: ["rss feed", "my rss feeds", "news from freshrss", "what's new"],
    execute: async (args, ctx) => {
      const { t, page } = ctx;
      if (!_isOpenTo(ctx)) return null;
      if (!_isSetUp(ctx)) return <p>{t("notSetUp")}</p>;
      const query = args.trim();
      const words = query.toLowerCase();
      try {
        const items = (await getArticles(ctx)).filter(({ title, snippet }) =>
          `${title}\n${snippet}`.toLowerCase().includes(words));
        return {
          title: query ? `FreshRSS - "${query}"` : `FreshRSS - ${t("latest")}`,
          html: items.length
            ? _onPage(items, page).map((item) => <Article item={item} />)
            : <p>{query ? t("noneFor", { query }) : t("none")}</p>,
          totalPages: Math.ceil(items.length / PAGE_SIZE) || 1,
        };
      } catch (err) {
        console.warn("freshrss: no articles", err);
        return <p>{t("failed")}</p>;
      }
    },
  },
  routes: [
    {
      method: "get",
      path: "/feed",
      rateLimit: false,
      doc: {
        summary: "freshrss-slot.api.feed.summary",
        description: "freshrss-slot.api.feed.description",
        query: {
          type: "object",
          properties: {
            page: { type: "integer", minimum: 1, default: 1, description: "freshrss-slot.api.feed.page" },
            perPage: { type: "integer", minimum: 1, maximum: MAX_PAGE_SIZE, default: PAGE_SIZE, description: "freshrss-slot.api.feed.perPage" },
          },
          required: [],
        },
        response: "json",
        responseSchema: {
          type: "object",
          properties: {
            results: { type: "array", items: ITEM_SCHEMA },
            showOnDesktop: { type: "boolean" },
          },
        },
      },
      handler: async (_request, ctx) => {
        if (!_isOpenTo(ctx)) return _shallNotPass();
        const page = _wholeNumber(ctx.query.page, 1);
        const size = _wholeNumber(ctx.query.perPage, PAGE_SIZE, MAX_PAGE_SIZE);
        const items = _isSetUp(ctx)
          ? await getArticles(ctx).catch((err) => {
              console.warn("freshrss: no articles", err);
              return [];
            })
          : [];
        return Response.json({ results: _onPage(items, page, size), showOnDesktop: ctx.settings.showOnDesktop });
      },
    },
    {
      method: "post",
      path: "/mark-read",
      rateLimit: false,
      doc: {
        summary: "freshrss-slot.api.markRead.summary",
        description: "freshrss-slot.api.markRead.description",
        body: {
          type: "object",
          properties: { id: { type: "string", description: "freshrss-slot.api.item.id" } },
          required: ["id"],
        },
        bodyType: "json",
        response: "json",
        responseSchema: { type: "object", properties: { ok: { type: "boolean" } } },
      },
      handler: async (request, ctx) => {
        if (!_isOpenTo(ctx)) return _shallNotPass();
        const { id } = await request.json().catch(() => ({}));
        if (!id) return Response.json({ ok: false }, { status: 400 });
        try {
          await markRead(id, ctx);
          return Response.json({ ok: true });
        } catch (err) {
          console.warn("freshrss: could not mark an article as read", err);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  ],
});
