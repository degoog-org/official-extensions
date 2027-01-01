import { extension, Notice } from "degoog";
import Board from "./board.client.jsx";
import { Widgets } from "./widgets.client.jsx";
import { createClient, flattenWidgets } from "./api.ts";
import {
  applyLayout,
  readPageLayout,
  readSelectedPage,
  writePageLayout,
  writeSelectedPage,
} from "./layout.ts";
import { cardSize } from "./facts.ts";
import { isPickable, shape } from "./shape.ts";

const SECRET_MASK = "__SET__";
const MIN_CACHE_MS = 15000;
const TITLE = "Dynacat";
const KNOWN_REFUSALS = { 401: "401", 403: "401", 404: "404", 429: "429" };

let _cache = null;

const _isOpenTo = ({ settings, authenticated }) =>
  !settings.gateBehindAuth || authenticated === true;
const _shallNotPass = () =>
  Response.json({ error: "You shall not pass!" }, { status: 401 });
const _activePage = async ({ settings }) =>
  (await readSelectedPage()) || settings.page.trim();

const _explain = (err, t) =>
  err.status
    ? t(`errors.${KNOWN_REFUSALS[err.status] ?? "other"}`, {
        status: err.status,
      })
    : err.message;

const _client = ({ settings, fetch }, given = {}) => {
  const typed = (key) =>
    (given[key] === SECRET_MASK ? "" : given[key]) || settings[key];
  return createClient({
    baseUrl: typed("baseUrl"),
    token: typed("apiToken"),
    username: typed("username").trim(),
    password: typed("password"),
    fetchFn: (url, init) => fetch(url, { ...init, proxy: false }),
  });
};

const _page = async (ctx, slug, isForced) => {
  const ttl = Math.max(
    MIN_CACHE_MS,
    (ctx.settings.refreshSeconds || 60) * 1000,
  );
  if (!isForced && _cache?.slug === slug && Date.now() - _cache.at < ttl)
    return _cache.page;
  const page = await _client(ctx).getPage(slug);
  _cache = { slug, at: Date.now(), page };
  return page;
};

const _build = async (ctx, slug, isForced = false) => {
  const page = await _page(ctx, slug, isForced);
  const api = _client(ctx);
  const image = (path) => {
    const absolute = api.absolute(path);
    return absolute && ctx.signProxyUrl ? ctx.signProxyUrl(absolute) : "";
  };
  const widgets = flattenWidgets(page.widgets).filter(isPickable);
  const cards = applyLayout(widgets, await readPageLayout(page.slug)).map(
    (widget) => ({
      key: widget.key,
      title: widget.title,
      type: widget.type,
      visible: widget.visible,
      span: widget.span,
      size: cardSize(widget.type),
      error: widget.error,
      body: shape(widget, image),
    }),
  );
  return { page: page.slug, pageName: page.name || page.slug, cards };
};

const _listPages = async (ctx, signal) =>
  (await _client(ctx).listPages(signal)).map((page) => ({
    slug: page.slug,
    name: page.name || page.slug,
    widgets: (page.widgets || []).length,
  }));

const _saved = async (save, t) => {
  try {
    const slug = await save();
    if (!slug)
      return Response.json(
        { ok: false, error: t("errors.noPage") },
        { status: 400 },
      );
    _cache = null;
    return Response.json({ ok: true, page: slug });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 400 });
  }
};

const _toLayout = (cards) => {
  const entries = (Array.isArray(cards) ? cards : [])
    .map((entry) => ({ key: String(entry?.key || ""), entry }))
    .filter(({ key }) => key);
  return {
    order: entries.map(({ key }) => key),
    hidden: entries
      .filter(({ entry }) => entry.visible === false)
      .map(({ key }) => key),
    spans: Object.fromEntries(
      entries
        .filter(({ entry }) => Number(entry.span) === 2)
        .map(({ key }) => [key, 2]),
    ),
  };
};

const SAVED_SCHEMA = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    page: { type: "string", description: "api.saved.page" },
    error: { type: "string", description: "api.saved.error" },
  },
};

const CARDS_DOC = {
  summary: "api.cards.summary",
  description: "api.cards.description",
  query: {
    type: "object",
    properties: {
      force: { type: "string", enum: ["1"], description: "api.cards.force" },
    },
    required: [],
  },
  response: "json",
  responseSchema: {
    type: "object",
    properties: {
      configured: { type: "boolean" },
      showOnHome: { type: "boolean" },
      showOnMobile: { type: "boolean" },
      refreshSeconds: { type: "integer" },
      page: { type: "string", description: "api.cards.page" },
      pageName: { type: "string" },
      pages: {
        type: "array",
        items: {
          type: "object",
          properties: {
            slug: { type: "string" },
            name: { type: "string" },
            widgets: { type: "integer", description: "api.cards.widgets" },
          },
        },
      },
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            key: { type: "string" },
            title: { type: "string" },
            type: { type: "string" },
            visible: { type: "boolean" },
            span: { type: "integer", enum: [1, 2] },
            size: { type: "string", enum: ["small", "large"] },
            error: { type: "string" },
            body: { type: "object", description: "api.cards.body" },
          },
        },
      },
      error: { type: "string" },
    },
  },
};

const PAGE_DOC = {
  summary: "api.page.summary",
  description: "api.page.description",
  body: {
    type: "object",
    properties: { page: { type: "string", description: "api.page.page" } },
    required: ["page"],
  },
  bodyType: "json",
  response: "json",
  responseSchema: SAVED_SCHEMA,
};

const LAYOUT_DOC = {
  summary: "api.layout.summary",
  description: "api.layout.description",
  body: {
    type: "object",
    properties: {
      page: { type: "string", description: "api.layout.page" },
      cards: {
        type: "array",
        description: "api.layout.cards",
        items: {
          type: "object",
          properties: {
            key: { type: "string" },
            visible: { type: "boolean", default: true },
            span: { type: "integer", enum: [1, 2], default: 1 },
          },
          required: ["key"],
        },
      },
    },
    required: [],
  },
  bodyType: "json",
  response: "json",
  responseSchema: SAVED_SCHEMA,
};

export default extension({
  name: "Dynacat",
  description:
    "Pulls widget data from a Dynacat dashboard through its read-only API and shows the widgets you care about on the Degoog home page.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "baseUrl",
      label: "Dynacat URL",
      type: "url",
      required: true,
      placeholder: "http://dynacat:8080",
      description:
        "Base URL of your Dynacat instance. Its config needs `api.enabled: true`.",
    },
    {
      key: "apiToken",
      label: "API token",
      type: "password",
      secret: true,
      placeholder: "••••••••",
      description: "Value of `api.token` from the Dynacat config.",
    },
    {
      key: "page",
      label: "Default page",
      type: "select",
      description:
        "Dynacat page to start from. The page dropdown on the dashboard overrides this once you pick one.",
      optionsFrom: {
        dependsOn: ["baseUrl", "apiToken"],
        refreshLabel: "options.loadPages",
        emptyHint: "options.emptyHint",
      },
    },
    {
      key: "showOnHome",
      label: "Show on home page",
      type: "toggle",
      default: true,
      description: "Render the dashboard under the search bar.",
    },
    {
      key: "showOnMobile",
      label: "Show on mobile",
      type: "toggle",
      default: true,
      visibleWhen: { key: "showOnHome", equals: "true" },
    },
    {
      key: "refreshSeconds",
      label: "Refresh interval (seconds)",
      type: "number",
      default: 60,
      advanced: true,
      description:
        "How long degoog caches widget data before asking Dynacat again.",
    },
    {
      key: "gateBehindAuth",
      label: "Gate behind auth",
      type: "toggle",
      default: false,
      description:
        "Only people signed in to Settings see the dashboard, on the home page and through the bang, and can change its page or layout.",
    },
    {
      key: "username",
      label: "Username",
      type: "text",
      advanced: true,
      description: "Only needed for pages restricted with `allowed-users`.",
    },
    {
      key: "password",
      label: "Password",
      type: "password",
      secret: true,
      advanced: true,
    },
  ],
  configure: () => {
    _cache = null;
  },
  getFieldOptions: async (key, values, signal, ctx) => {
    if (key !== "page") return { options: [] };
    const { t } = ctx;
    if (!_client(ctx, values).base)
      return { options: [], notice: t("notices.setUrl") };
    try {
      const pages = await _client(ctx, values).listPages(signal);
      const options = pages.map((page) => ({
        value: page.slug,
        label: t("options.page", {
          name: page.name || page.slug,
          count: (page.widgets || []).length,
        }),
      }));
      return {
        options,
        notice: options.length ? undefined : t("notices.noPages"),
      };
    } catch (err) {
      return { options: [], notice: _explain(err, t) };
    }
  },
  slot: {
    position: "home",
    wide: true,
    execute: (_query, ctx) =>
      ctx.settings.baseUrl.trim() &&
      ctx.settings.showOnHome &&
      _isOpenTo(ctx) ? (
        <Board
          canEdit={ctx.authenticated === true}
          onPhone={ctx.settings.showOnMobile}
        />
      ) : null,
  },
  command: {
    trigger: "dynacat",
    aliases: ["dc"],
    supportsNojs: false,
    naturalLanguagePhrases: ["my dashboard", "server dashboard", "dynacat"],
    execute: async (args, ctx) => {
      const { t } = ctx;
      if (!_isOpenTo(ctx)) return { title: TITLE, html: "" };
      const slug = await _activePage(ctx);
      if (!ctx.settings.baseUrl.trim() || !slug)
        return {
          title: TITLE,
          html: <Notice>{t("command.notConfigured")}</Notice>,
        };
      try {
        const { cards, pageName } = await _build(ctx, slug);
        const query = args.trim().toLowerCase();
        const shown = cards.filter(
          ({ visible, title, type }) =>
            visible &&
            (title.toLowerCase().includes(query) ||
              type.toLowerCase().includes(query)),
        );
        return {
          title: `${TITLE} - ${pageName}`,
          html: (
            <Widgets
              cards={shown}
              empty={
                query
                  ? t("command.noMatchFor", { query })
                  : t("command.noMatch")
              }
            />
          ),
        };
      } catch (err) {
        return {
          title: TITLE,
          html: (
            <Notice variant="error">
              {t("command.unreachable", { reason: _explain(err, t) })}
            </Notice>
          ),
        };
      }
    },
  },
  routes: [
    {
      method: "get",
      path: "/cards",
      rateLimit: false,
      doc: CARDS_DOC,
      handler: async (_request, ctx) => {
        if (!_isOpenTo(ctx)) return _shallNotPass();
        const { settings, t } = ctx;
        const slug = await _activePage(ctx);
        const base = {
          configured: Boolean(settings.baseUrl.trim()),
          showOnHome: settings.showOnHome,
          showOnMobile: settings.showOnMobile,
          refreshSeconds:
            settings.refreshSeconds > 0 ? settings.refreshSeconds : 60,
          page: slug,
          pageName: "",
          pages: [],
          cards: [],
          error: "",
        };
        if (!base.configured) return Response.json(base);
        try {
          base.pages = await _listPages(ctx);
          if (!slug) return Response.json(base);
          return Response.json({
            ...base,
            ...(await _build(ctx, slug, ctx.query.force === "1")),
          });
        } catch (err) {
          return Response.json({ ...base, error: _explain(err, t) });
        }
      },
    },
    {
      method: "post",
      path: "/page",
      auth: true,
      rateLimit: false,
      doc: PAGE_DOC,
      handler: (request, { t }) =>
        _saved(async () => {
          const slug = String((await request.json())?.page || "").trim();
          if (slug) await writeSelectedPage(slug);
          return slug;
        }, t),
    },
    {
      method: "post",
      path: "/layout",
      auth: true,
      rateLimit: false,
      doc: LAYOUT_DOC,
      handler: (request, ctx) =>
        _saved(async () => {
          const body = await request.json();
          const slug = String(body?.page || "") || (await _activePage(ctx));
          if (slug) await writePageLayout(slug, _toLayout(body?.cards));
          return slug;
        }, ctx.t),
    },
  ],
});
