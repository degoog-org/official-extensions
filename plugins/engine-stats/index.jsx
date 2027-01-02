import { extension } from "degoog";
import { Heading, Runs, Summary } from "./report.jsx";
import {
  BUCKET_MS,
  loadStats,
  recordRun,
  setRetention,
  snapshot,
} from "./src/store.ts";

const WINDOWS = ["1h", "6h", "24h", "48h"];
const DEFAULT_WINDOW = "24h";

export default extension({
  id: "engine-stats",
  name: "Engine stats",
  description:
    "Records per-engine response times, failure rates and result counts, then shows them with !engine-stats.",

  settingsSchema: [
    {
      key: "retentionHours",
      label: "Retention (hours)",
      type: "number",
      default: "48",
      description:
        "How much history to keep. Older hourly buckets are dropped. Max 336.",
    },
    {
      key: "defaultWindow",
      label: "Default window",
      type: "select",
      default: DEFAULT_WINDOW,
      options: WINDOWS,
      description:
        "Window shown when !engine-stats is used without an argument.",
    },
    {
      key: "gateBehindAuth",
      label: "Gate behind auth",
      type: "toggle",
      default: "false",
      description:
        "Only people signed in to Settings can see the stats. Recording keeps running for every search either way.",
    },
  ],

  configure: (settings) => setRetention(settings.retentionHours ?? 48),
  init: () => loadStats(),

  interceptor: {
    name: "Engine stats recorder",
    description: "Passive recorder for per-engine search telemetry.",
    isClientExposed: false,
    priority: -100,
    intercept: async (query) => ({ query }),
    observe(report) {
      try {
        recordRun(report);
      } catch (err) {
        console.warn("[engine-stats] failed to record engine run", err);
      }
    },
  },

  command: {
    trigger: "engine-stats",
    wide: true,
    aliases: ["enginestats", "estats"],
    naturalLanguagePhrases: [
      "engine stats",
      "engine statistics",
      "engine health",
    ],
    description:
      "Shows per-engine response times, failure rates and result counts.",
    isClientExposed: false,
    supportsNojs: false,
    execute(args, ctx) {
      if (ctx.settings.gateBehindAuth && !ctx.authenticated)
        return { title: "Engine stats", html: "" };

      const asked = [args.trim().toLowerCase(), ctx.settings.defaultWindow];
      const active =
        asked.find((each) => WINDOWS.includes(each)) ?? DEFAULT_WINDOW;
      const rows = snapshot(parseInt(active, 10) * BUCKET_MS);
      const basePath = ctx.apiBase.split("/api/plugin/")[0];

      return {
        title: `Engine stats (last ${active})`,
        html: (
          <div class="es-command">
            <Heading windows={WINDOWS} active={active} basePath={basePath} />
            <Summary rows={rows} />
            <Runs rows={rows} />
            <p class="es-foot">
              Percentiles are bucketed approximations. Cache replays are counted
              separately and never affect timings.
            </p>
          </div>
        ),
      };
    },
  },
});
