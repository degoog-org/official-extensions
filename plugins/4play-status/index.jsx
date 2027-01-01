import { extension } from "degoog";
import Status from "./status.client.jsx";
import { Locked } from "./parts.client.jsx";
import { streamOf } from "./stream.ts";
import {
  clear,
  pickTransport,
  snapshot,
  testTransport,
  transportOptions,
} from "./transport.ts";

const CLEAR_SCOPES = ["all", "session", "captcha"];
const WRONG_BODY =
  'expected {scope:"all"}, {scope:"session", key} or {scope:"captcha", tabId?}';
const ONLY_WHEN_OPEN = { key: "accessMode", equals: ["admin", "open"] };

const SNAPSHOT_SCHEMA = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    transport: {
      type: "string",
      nullable: true,
      description: "api.snapshot.transport",
    },
    status: {
      type: "object",
      nullable: true,
      description: "api.snapshot.status",
    },
    candidates: {
      type: "array",
      items: { type: "string" },
      description: "api.snapshot.candidates",
    },
    firefoxUrl: { type: "string", description: "api.snapshot.firefoxUrl" },
    proxies: {
      type: "object",
      nullable: true,
      description: "api.snapshot.proxies",
    },
    hint: { type: "string", nullable: true, description: "api.snapshot.hint" },
  },
};

const OUTCOME = {
  ok: { type: "boolean" },
  transport: { type: "string" },
  message: { type: "string", nullable: true },
};

const _refuse = (status, error) => Response.json({ error }, { status });

const _lockOf = ({ settings: { accessMode }, authenticated }) => {
  if (accessMode === "locked") return "settings";
  return accessMode === "open" || authenticated ? undefined : "admin";
};

const _guarded = (handler) => (request, ctx) => {
  const lock = _lockOf(ctx);
  if (lock === "settings")
    return _refuse(403, "the 4play status view is locked in plugin settings");
  return lock ? _refuse(401, "You shall not pass!") : handler(request, ctx);
};

const _withTransport = async (ctx, run) => {
  const transport = await pickTransport(ctx);
  return transport ? run(transport) : _refuse(404, "no 4play transport found");
};

const _whatToClear = ({ scope, key, tabId }) => {
  if (!CLEAR_SCOPES.includes(scope)) return null;
  const isKey = typeof key === "string" && key !== "";
  if (scope === "session" && !isKey) return null;
  return {
    scope,
    ...(isKey && { key }),
    ...(scope === "captcha" && Number.isInteger(tabId) && { tabId }),
  };
};

export default extension({
  name: "4play status",
  description:
    "Live status of the 4play transport, with its connection, warmed origins, the proxy each one rides, blocked sessions and open captchas.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "accessMode",
      label: "Status view access",
      type: "select",
      options: ["admin", "open", "locked"],
      default: "admin",
      description:
        "admin only lets people signed in to Settings view, test and clear 4play status. open lets anyone who can run the bang use the card. locked turns the status API off for everyone.",
    },
    {
      key: "transportName",
      label: "4play transport",
      type: "select",
      optionsFrom: {
        auto: true,
        refreshLabel: "Refresh",
        emptyHint: "Run one search through 4play, then refresh.",
      },
      description:
        "The transport this card reports on. 4play transports announce themselves on their first fetch, so the list fills up once you've searched through one. Leave it on the first entry unless you run more than one.",
      visibleWhen: ONLY_WHEN_OPEN,
    },
    {
      key: "firefoxUrl",
      label: "Firefox browser link",
      type: "text",
      default: "",
      description:
        "A URL that opens the Firefox running the 4play extension, such as a noVNC address like http://192.168.86.233:6080. The card then shows an 'Open Firefox' button and a link next to each captcha that needs you. It can't open a specific tab, so you pick the flagged one yourself.",
      visibleWhen: ONLY_WHEN_OPEN,
    },
  ],

  getFieldOptions: (key, _values, _signal, ctx) =>
    key === "transportName" ? transportOptions(ctx) : { options: [] },

  command: {
    trigger: "4play",
    aliases: ["fourplay"],
    supportsNojs: false,
    wide: true,
    execute(_args, ctx) {
      const lock = _lockOf(ctx);
      return {
        title: ctx.t("title"),
        html:
          lock === "settings" ? <Locked by={lock} /> : <Status lock={lock} />,
      };
    },
  },

  routes: [
    {
      method: "get",
      path: "/status",
      rateLimit: true,
      doc: {
        summary: "api.status.summary",
        description: "api.status.description",
        response: "json",
        responseSchema: SNAPSHOT_SCHEMA,
      },
      handler: _guarded(async (_request, ctx) =>
        Response.json(await snapshot(ctx)),
      ),
    },
    {
      method: "get",
      path: "/stream",
      rateLimit: true,
      doc: {
        summary: "api.stream.summary",
        description: "api.stream.description",
        response: "sse",
      },
      handler: _guarded(({ signal }, ctx) =>
        streamOf(() => snapshot(ctx), signal),
      ),
    },
    {
      method: "post",
      path: "/ping",
      rateLimit: true,
      doc: {
        summary: "api.ping.summary",
        description: "api.ping.description",
        response: "json",
        responseSchema: { type: "object", properties: OUTCOME },
      },
      handler: _guarded((_request, ctx) =>
        _withTransport(ctx, async (transport) =>
          Response.json(await testTransport(transport, ctx)),
        ),
      ),
    },
    {
      method: "post",
      path: "/clear",
      rateLimit: true,
      doc: {
        summary: "api.clear.summary",
        description: "api.clear.description",
        body: {
          type: "object",
          properties: {
            scope: {
              type: "string",
              enum: CLEAR_SCOPES,
              description: "api.clear.scope",
            },
            key: { type: "string", description: "api.clear.key" },
            tabId: { type: "integer", description: "api.clear.tabId" },
          },
          required: ["scope"],
        },
        bodyType: "json",
        response: "json",
        responseSchema: {
          type: "object",
          properties: {
            ...OUTCOME,
            pending: { type: "boolean", description: "api.clear.pending" },
          },
        },
        destructive: true,
      },
      handler: _guarded(async (request, ctx) => {
        const body = await request.json().catch(() => undefined);
        if (body === undefined) return _refuse(400, "invalid JSON body");
        const what = _whatToClear(body ?? {});
        if (!what) return _refuse(400, WRONG_BODY);
        return _withTransport(ctx, async (transport) => {
          const answer = await clear(transport, what, ctx);
          return Response.json(answer, { status: answer.pending ? 202 : 200 });
        });
      }),
    },
  ],
});
