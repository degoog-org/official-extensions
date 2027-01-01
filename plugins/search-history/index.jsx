import { Button, extension, Icon } from "degoog";
import { editHistory, readHistory } from "./history.ts";

const PER_PAGE = 20;
const DEFAULT_MAX_ENTRIES = 1000;
const MOST_ENTRIES = 100000;
const DEFAULT_LIMIT = 10;
const MOST_LISTED = 100;
const COMMAND = "!history";

const ENTRY_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", description: "api.entry.id" },
    entry: { type: "string", description: "api.entry.entry" },
    timestamp: {
      type: "string",
      format: "date-time",
      description: "api.entry.timestamp",
    },
  },
};

const _isOpen = ({ settings, authenticated }) =>
  !settings.gateBehindAuth || authenticated;

const _refuse = (error, status = 400) => Response.json({ error }, { status });

const _locked = () => _refuse("You shall not pass!", 401);

const _mayChange = (request, ctx) =>
  _isOpen(ctx) && request.headers.get("sec-fetch-site") !== "cross-site";

const _unreadable = () => _refuse("The history file cannot be read", 500);

const _maxEntries = ({ maxEntries }) => {
  const asked = parseInt(maxEntries, 10);
  return Number.isFinite(asked) && asked > 0
    ? Math.min(MOST_ENTRIES, asked)
    : DEFAULT_MAX_ENTRIES;
};

const _newestFirst = async () => [...((await readHistory()) ?? [])].reverse();

const _searchAddress = ({ apiBase }, query) =>
  `${apiBase.split("/api/plugin/")[0]}/search?q=${encodeURIComponent(query)}`;

const _when = (timestamp) => {
  const date = new Date(timestamp || NaN);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    dateStyle: "short",
    timeStyle: "short",
  });
};

const Row = ({ item }, ctx) => (
  <div class="result-item">
    <div class="result-body">
      <div class="result-url-row">
        <span class="result-favicon result-favicon--clock">
          <Icon name="fa-regular fa-clock" />
        </span>
        <cite class="result-cite">{_when(item.timestamp)}</cite>
        <Button
          variant="icon"
          class="history-delete-btn"
          href={`${ctx.apiBase}/delete?id=${encodeURIComponent(item.id)}&return=bang`}
          aria-label={ctx.t("delete")}
        >
          <Icon name="fa-regular fa-trash-can" />
        </Button>
      </div>
      <a class="result-title" href={_searchAddress(ctx, item.entry ?? "")}>
        {String(item.entry ?? "")}
      </a>
    </div>
  </div>
);

const History = ({ items }, { t }) => (
  <div class="search-history-result">
    {items.length > 0 ? (
      items.map((item) => <Row item={item} />)
    ) : (
      <div class="no-results">{t("empty")}</div>
    )}
  </div>
);

export default extension({
  name: "Search history",
  description:
    "Stores search history in data/history.json with timestamps; !history shows a paginated, deletable list.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "maxEntries",
      label: "Max entries",
      type: "text",
      placeholder: "1000",
      description:
        "Maximum number of history entries to keep (oldest removed when exceeded).",
    },
    {
      key: "gateBehindAuth",
      label: "Gate behind auth",
      type: "toggle",
      default: "false",
      description:
        "Only people signed in to Settings can read, add to or delete the history. Everyone else's searches are not recorded.",
    },
  ],
  command: {
    trigger: "history",
    aliases: [],
    naturalLanguagePhrases: ["search history", "history"],
    supportsNojs: false,
    execute: async (_args, ctx) => {
      if (!_isOpen(ctx)) return null;
      const entries = await _newestFirst();
      const totalPages = Math.max(1, Math.ceil(entries.length / PER_PAGE));
      const start =
        (Math.min(Math.max(1, ctx.page), totalPages) - 1) * PER_PAGE;
      return {
        html: <History items={entries.slice(start, start + PER_PAGE)} />,
        totalPages,
      };
    },
  },
  routes: [
    {
      method: "get",
      path: "/list",
      rateLimit: false,
      doc: {
        summary: "api.list.summary",
        description: "api.list.description",
        query: {
          type: "object",
          properties: {
            limit: {
              type: "integer",
              minimum: 1,
              maximum: MOST_LISTED,
              description: "api.list.limit",
            },
          },
          required: [],
        },
        response: "json",
        responseSchema: { type: "array", items: ENTRY_SCHEMA },
      },
      handler: async (_request, ctx) => {
        if (!_isOpen(ctx)) return _locked();
        const asked = ctx.query.limit;
        const limit = asked
          ? Math.min(
              MOST_LISTED,
              Math.max(1, parseInt(asked, 10) || DEFAULT_LIMIT),
            )
          : undefined;
        return Response.json((await _newestFirst()).slice(0, limit));
      },
    },
    {
      method: "post",
      path: "/append",
      rateLimit: false,
      doc: {
        summary: "api.append.summary",
        description: "api.append.description",
        body: {
          type: "object",
          properties: {
            entry: {
              type: "string",
              description: "api.append.entry",
              example: "degoog",
            },
          },
          required: ["entry"],
        },
        bodyType: "json",
        response: "json",
        responseSchema: ENTRY_SCHEMA,
      },
      handler: async (request, ctx) => {
        if (!_mayChange(request, ctx)) return _locked();
        let body;
        try {
          body = JSON.parse((await request.text()) || "{}");
        } catch {
          return _refuse("Invalid JSON");
        }
        const entry = typeof body?.entry === "string" ? body.entry.trim() : "";
        if (!entry) return _refuse("Missing or empty entry");
        if (entry === COMMAND || entry.startsWith(`${COMMAND} `))
          return _refuse("Cannot store bang command");

        const wanted = entry.toLowerCase();
        let stored;
        const saved = await editHistory((history) => {
          const at = history.findIndex(
            (each) => String(each.entry || "").toLowerCase() === wanted,
          );
          const [known] = at < 0 ? [] : history.splice(at, 1);
          stored = {
            id: known ? known.id : crypto.randomUUID(),
            entry: known ? known.entry : entry,
            timestamp: new Date().toISOString(),
          };
          history.push(stored);
          if (!known)
            history.splice(
              0,
              Math.max(0, history.length - _maxEntries(ctx.settings)),
            );
          return true;
        });
        return saved ? Response.json(stored) : _unreadable();
      },
    },
    {
      method: "get",
      path: "/delete",
      rateLimit: false,
      doc: {
        summary: "api.delete.summary",
        description: "api.delete.description",
        query: {
          type: "object",
          properties: {
            id: { type: "string", description: "api.delete.id" },
            return: {
              type: "string",
              enum: ["bang"],
              description: "api.delete.return",
            },
          },
          required: ["id"],
        },
        response: "json",
        responseSchema: {
          type: "object",
          properties: {
            ok: { type: "boolean" },
          },
        },
        destructive: true,
      },
      handler: async (request, ctx) => {
        if (!_mayChange(request, ctx)) return _locked();
        const { id, return: backTo } = ctx.query;
        if (!id) return _refuse("Missing id");
        const removed = await editHistory((history) => {
          const at = history.findIndex((each) => String(each.id) === id);
          if (at >= 0) history.splice(at, 1);
          return at >= 0;
        });
        if (removed === null) return _unreadable();
        if (backTo === "bang") {
          return Response.redirect(
            `${new URL(request.url).origin}${_searchAddress(ctx, COMMAND)}`,
            302,
          );
        }
        return removed
          ? Response.json({ ok: true })
          : _refuse("Not found", 404);
      },
    },
  ],
});
