import { Card, Grid, Stat } from "degoog";
import { duration } from "./parts.client.jsx";

const _replay = (replay, t) => {
  if (!replay) return [t("tiles.unknown"), t("tiles.unknownHint")];
  const { mode, profile } = replay;
  if (mode === "library")
    return [t("tiles.library"), t("tiles.libraryHint", { profile }), "success"];
  if (mode === "binary")
    return [t("tiles.binary"), t("tiles.binaryHint", { profile })];
  return [t("tiles.browser"), t("tiles.browserHint"), "danger"];
};

const _sessions = (sessions, t) => {
  const primed = sessions.filter(({ alive }) => alive).length;
  const blocked = sessions.filter((session) => session.blocked).length;
  return [
    sessions.length,
    t("tiles.sessionsHint", { primed, blocked }),
    blocked ? "danger" : primed && "success",
  ];
};

const _containers = ({ leased = 0, idle = 0, max = 0 } = {}, t) => [
  `${leased + idle} / ${max}`,
  t("tiles.containersHint", { leased, idle }),
];

const _captchas = (tabs, t) => {
  const count = Array.isArray(tabs) ? tabs.length : Number(tabs) || 0;
  return count
    ? [count, t("tiles.captchasHint"), "danger"]
    : [0, t("tiles.noCaptchas")];
};

const _proxies = (lineup, t) => {
  if (!lineup.length) return [t("tiles.none"), t("tiles.noProxies")];
  const count = lineup.filter(({ benched }) => benched.length).length;
  return [lineup.length, t("tiles.proxiesHint", { count }), count && "danger"];
};

const _warmup = ({ intervalMs, tracked = [] } = {}, t) => [
  intervalMs
    ? t("tiles.every", { time: duration(intervalMs) })
    : t("tiles.off"),
  tracked.length
    ? t("tiles.warmupHint", { count: tracked.length })
    : t("tiles.noWarmup"),
];

export const Tiles = ({ status, lineup }, { t }) => (
  <Grid columns={3} min="11rem">
    {[
      ["sessions", _sessions(status.sessions, t)],
      ["containers", _containers(status.containers, t)],
      ["captchas", _captchas(status.captchaTabs, t)],
      ["replays", _replay(status.replay, t)],
      ["proxies", _proxies(lineup, t)],
      ["warmup", _warmup(status.autoWarm, t)],
    ].map(([name, [value, hint, tone]]) => (
      <Card>
        <Stat
          class={tone || undefined}
          label={t(`tiles.${name}`)}
          value={value}
        >
          {hint}
        </Stat>
      </Card>
    ))}
  </Grid>
);
