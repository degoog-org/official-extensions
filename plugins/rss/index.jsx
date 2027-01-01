import { Badge, Notice, Result, extension } from "degoog";
import Feed from "./feed.client.jsx";
import { DEFAULT_FEEDS, feedsOf, readAll, readFeed } from "./feeds.ts";

const PAGE_SIZE = 20;
const SNIPPET_LENGTH = 200;

const _isOpenTo = ({ settings, authenticated }) =>
  !settings.gateBehindAuth || authenticated;
const _onPage = (items, page) =>
  items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
const _wholeNumber = (text, least) =>
  Math.max(least, Number.parseInt(text, 10) || least);
const _shallNotPass = () =>
  Response.json({ error: "You shall not pass!" }, { status: 401 });

const Article = ({ item }, { ago }) => (
  <Result
    title={item.title}
    url={item.url}
    snippet={item.snippet.slice(0, SNIPPET_LENGTH)}
    image={item.thumbnail}
    favicon={item.favicon}
  >
    <Badge>{item.source}</Badge> <small>{ago(item.pubDate)}</small>
  </Result>
);

const ITEM_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    url: { type: "string" },
    snippet: { type: "string" },
    source: { type: "string", description: "api.item.source" },
    thumbnail: { type: "string", description: "api.item.thumbnail" },
    favicon: { type: "string" },
    pubDate: { type: "string", format: "date-time", nullable: true },
  },
};

export default extension({
  name: "Home RSS Feeds",
  description: "RSS/Atom news feed reader with home page integration",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "urls",
      label: "Feed URLs",
      type: "urllist",
      description:
        "Manage your RSS/Atom feed URLs. Remove individual feeds or add new ones below.",
      placeholder: "https://example.com/feed.xml",
    },
    {
      key: "showOnDesktop",
      label: "Show news on desktop",
      type: "toggle",
      description:
        "Display the news feed on the home page on desktop too (horizontal scrolling).",
    },
    {
      key: "gateBehindAuth",
      label: "Gate behind auth",
      type: "toggle",
      default: false,
      description:
        "Only people signed in to Settings see your feeds, on the home page and through the bang.",
    },
  ],
  slot: {
    position: "home",
    wide: true,
    execute: (_query, ctx) =>
      _isOpenTo(ctx) ? (
        <Feed
          feeds={feedsOf(ctx).length}
          onDesktop={ctx.settings.showOnDesktop}
        />
      ) : null,
  },
  command: {
    trigger: "rss",
    aliases: ["news", "feed"],
    naturalLanguagePhrases: ["latest news", "news feed", "rss feed"],
    defaultFeedUrls: DEFAULT_FEEDS,
    execute: async (args, ctx) => {
      const { t, page } = ctx;
      if (!_isOpenTo(ctx)) return null;
      const query = args.trim();
      const words = query.toLowerCase();
      const items = (await readAll(ctx)).filter(({ title, snippet }) =>
        `${title}\n${snippet}`.toLowerCase().includes(words),
      );
      return {
        title: `${t("title")} - ${query ? `"${query}"` : t("latest")}`,
        html: items.length ? (
          _onPage(items, page).map((item) => <Article item={item} />)
        ) : (
          <Notice>{query ? t("noneFor", { query }) : t("none")}</Notice>
        ),
        totalPages: Math.ceil(items.length / PAGE_SIZE) || 1,
      };
    },
  },
  routes: [
    {
      method: "get",
      path: "/feed",
      rateLimit: false,
      doc: {
        summary: "api.feed.summary",
        description: "api.feed.description",
        query: {
          type: "object",
          properties: {
            page: {
              type: "integer",
              minimum: 1,
              default: 1,
              description: "api.feed.page",
            },
            feed: { type: "integer", minimum: 0, description: "api.feed.feed" },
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
        const { page, feed } = ctx.query;
        const results = feed
          ? await readFeed(_wholeNumber(feed, 0), ctx)
          : _onPage(await readAll(ctx), _wholeNumber(page, 1));
        return Response.json({
          results,
          showOnDesktop: ctx.settings.showOnDesktop,
        });
      },
    },
  ],
});
