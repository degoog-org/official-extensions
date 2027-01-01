import { extension, Grid, Image, Popover } from "degoog";
import { appsIn } from "./apps.ts";

const _isOpenTo = ({ settings, authenticated }) =>
  !settings.gateBehindAuth || authenticated;

const OTHER_SITE = /^https?:/i;

const _icon = (picture, ctx) =>
  OTHER_SITE.test(picture) ? ctx.signProxyUrl(picture) : picture;

const SPOTS = [5, 12, 19];

const Dots = () => (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="currentColor"
    aria-hidden="true"
  >
    {SPOTS.flatMap((y) => SPOTS.map((x) => <circle cx={x} cy={y} r="2" />))}
  </svg>
);

const App = ({ app }) => (
  <a class="app" href={app.url} target="_blank" rel="noopener noreferrer">
    <Image
      class="icon"
      src={app.picture}
      width={40}
      height={40}
      fallback={<b aria-hidden="true">{app.label.slice(0, 1)}</b>}
    />
    <span class="label">{app.label}</span>
  </a>
);

const Apps = ({ apps }, { t }) => (
  <>
    <h3>{t("apps")}</h3>
    <Grid columns={3} min="4rem" empty={t("empty")}>
      {apps.map((app) => (
        <App app={app} />
      ))}
    </Grid>
  </>
);

export default extension({
  name: "Apps pocket",
  description:
    "Adds a Google-style apps grid next to the settings icon. Each app has a label, icon URL and link.",
  settingsSchema: [
    {
      key: "appsJson",
      label: "Apps",
      type: "list",
      addLabel: "+ Add app",
      description:
        "Label and URL are required. Icon accepts a full image URL, a dashboard-icons name (e.g. jotty), or a selfh.st name prefixed with sh- (e.g. sh-jotty); it falls back to the first letter of the label.",
      itemSchema: [
        { key: "label", label: "Label", type: "text", placeholder: "Gmail" },
        {
          key: "icon",
          label: "Icon URL or name",
          type: "text",
          placeholder: "jotty, sh-jotty, or https://.../icon.png",
        },
        {
          key: "url",
          label: "URL",
          type: "text",
          placeholder: "https://mail.google.com",
        },
      ],
    },
    {
      key: "gateBehindAuth",
      label: "Gate behind auth",
      type: "toggle",
      default: "false",
      description:
        "Only people signed in to Settings see the apps grid. Everyone else gets no launcher and the apps list stays private.",
    },
  ],
  isClientExposed: false,

  routes: [
    {
      method: "get",
      path: "/apps",
      rateLimit: false,
      doc: {
        summary: "api.apps.summary",
        description: "api.apps.description",
        response: "json",
        responseSchema: {
          type: "object",
          properties: {
            apps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  icon: { type: "string", description: "api.apps.icon" },
                  url: { type: "string" },
                },
              },
            },
          },
        },
      },
      handler: (_request, ctx) => {
        if (!_isOpenTo(ctx))
          return Response.json(
            { error: "You shall not pass!" },
            { status: 401 },
          );
        const apps = appsIn(ctx.settings.appsJson);
        return Response.json({
          apps: apps.map(({ label, picture, url }) => ({
            label,
            icon: _icon(picture, ctx),
            url,
          })),
        });
      },
    },
  ],

  command: {
    trigger: "apps",
    supportsNojs: false,
    execute: (_, ctx) => ({
      title: ctx.t("apps"),
      html: _isOpenTo(ctx) && <p>{ctx.t("usage")}</p>,
    }),
  },

  slot: {
    position: "header",
    execute: (_, ctx) =>
      _isOpenTo(ctx) && (
        <Popover icon={<Dots />} label={ctx.t("apps")}>
          <Apps apps={appsIn(ctx.settings.appsJson)} />
        </Popover>
      ),
  },
});
