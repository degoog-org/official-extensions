import {
  EXCLUDED_TYPES,
  WEATHER_BAR_MIN_PCT,
  clampPct,
  containerTone,
  duration,
  hostOf,
  isScalar,
  num,
  safeHref,
  toneFor,
} from "./facts.ts";

export type Tone = "ok" | "warn" | "bad" | "neutral";
export type Words =
  | string
  | { key: string; count?: number; vars?: Record<string, string> }
  | { at: string };

export interface Row {
  dot?: Tone;
  image?: string;
  title: string;
  href?: string;
  meta?: Words[];
  spark?: { points: string; tone: Tone };
  value?: string;
  side?: { words: Words; tone?: Tone }[];
  pill?: { text: string; tone: Tone };
}

export interface Meter {
  label: Words;
  pct: number;
  tone: Tone;
  detail: string;
}

export interface Server {
  down?: Words;
  name?: string;
  platform?: string;
  uptime?: string;
  meters?: Meter[];
}

export interface Column {
  label: string;
  temperature: string;
  height: number;
  isRain: boolean;
  isNow: boolean;
}

export type Body =
  | { kind: "empty"; note: string }
  | { kind: "error"; text: Words }
  | { kind: "servers"; servers: Server[] }
  | {
      kind: "weather";
      temperature: string;
      feels: string;
      code: number;
      place: string;
      columns: Column[];
    }
  | {
      kind: "list";
      summary?: { words: Words; tone: Tone }[];
      isStacked?: boolean;
      rows: Row[];
    }
  | {
      kind: "generic";
      tiles: { label: string; value: string }[];
      groups: {
        label: string;
        text?: string;
        columns?: string[];
        rows?: string[][];
      }[];
    };

export interface Source {
  type: string;
  error?: string;
  data?: any;
}

type Image = (path: string) => string;
type Shaper = (data: any, image: Image) => Body;

const _empty = (note: string): Body => ({ kind: "empty", note });

const _list = (
  items: any[] | undefined,
  note: string,
  toBody: (items: any[]) => Body,
): Body => (items?.length ? toBody(items) : _empty(note));

const _link = (url: unknown, title: unknown): Pick<Row, "title" | "href"> => ({
  title: String(title ?? ""),
  href: url ? safeHref(url as string) || undefined : undefined,
});

const _meter = (label: Words, used: unknown, detail: string): Meter => {
  const pct = clampPct(used);
  return { label, pct, tone: toneFor(pct), detail };
};

const _server = (server: any): Server => {
  const info = server.Info || {};
  const cpu = info.CPU || {};
  const memory = info.Memory || {};
  if (!server.IsReachable)
    return { down: server.StatusText || { key: "widget.unreachable" } };
  const meters: Meter[] = [];
  if (cpu.LoadIsAvailable) {
    meters.push(
      _meter(
        "CPU",
        cpu.Load1Percent,
        cpu.TemperatureIsAvailable ? `${num(cpu.TemperatureC)}°C` : "",
      ),
    );
  }
  if (memory.IsAvailable) {
    meters.push(
      _meter(
        { key: "widget.memory" },
        memory.UsedPercent,
        `${num(memory.UsedMB)} / ${num(memory.TotalMB)} MB`,
      ),
    );
  }
  for (const mount of (info.Mountpoints || []).slice(0, 3)) {
    meters.push(
      _meter(
        mount.Name || mount.Path || { key: "widget.disk" },
        mount.UsedPercent,
        `${num(mount.UsedMB / 1024, 1)} / ${num(mount.TotalMB / 1024, 1)} GB`,
      ),
    );
  }
  return {
    name: info.Hostname || "server",
    platform: info.Platform || "",
    uptime: info.BootTime ? duration(Date.now() / 1000 - info.BootTime) : "",
    meters,
  };
};

const servers: Shaper = (data) =>
  _list(data.Servers, "widget.noServers", (items) => ({
    kind: "servers",
    servers: items.map(_server),
  }));

const weather: Shaper = (data) => {
  const place = data.Place || {};
  const current = data.Weather || {};
  const labels = data.TimeLabels || [];
  return {
    kind: "weather",
    temperature: num(current.Temperature),
    feels: num(current.ApparentTemperature),
    code: Number(current.WeatherCode),
    place: [place.Name, place.Country].filter(Boolean).join(", "),
    columns: (current.Columns || []).map((column: any, i: number) => ({
      label: String(labels[i] || ""),
      temperature: num(column.Temperature),
      height: Math.round(
        WEATHER_BAR_MIN_PCT +
          (Number(column.Scale) || 0) * (100 - WEATHER_BAR_MIN_PCT),
      ),
      isRain: Boolean(column.HasPrecipitation),
      isNow: i === current.CurrentColumn,
    })),
  };
};

const markets: Shaper = (data) =>
  _list(data.Markets, "widget.noMarkets", (items) => ({
    kind: "list",
    rows: items.map((market) => {
      const change = Number(market.PercentChange) || 0;
      const tone: Tone = change >= 0 ? "ok" : "bad";
      return {
        title: String(market.Name ?? ""),
        spark: market.SvgChartPoints
          ? { points: String(market.SvgChartPoints), tone }
          : undefined,
        value: `${market.Currency || ""}${num(market.Price, market.PriceHint ?? 2)}`,
        side: [{ words: `${change >= 0 ? "+" : ""}${num(change, 2)}%`, tone }],
      };
    }),
  }));

const monitor: Shaper = (data) =>
  _list(data.Sites, "widget.noSites", (sites) => {
    const failing = sites.filter((site) => site.StatusStyle !== "ok").length;
    const summary: { words: Words; tone: Tone }[] = [
      {
        words: { key: "widget.up", count: sites.length - failing },
        tone: "ok",
      },
    ];
    if (failing)
      summary.push({
        words: { key: "widget.down", count: failing },
        tone: "bad",
      });
    return {
      kind: "list",
      summary,
      rows: sites.map((site) => {
        const tone: Tone = site.StatusStyle === "ok" ? "ok" : "bad";
        const time = site.Status?.ResponseTime;
        const status = site.StatusLabel || site.StatusText || "";
        return {
          dot: tone,
          ..._link(site.URL, site.Title || hostOf(site.URL)),
          side: time ? [{ words: `${num(time / 1e6)}ms` }] : [],
          pill: status ? { text: String(status), tone } : undefined,
        };
      }),
    };
  });

const containers: Shaper = (data) =>
  _list(data.Containers, "widget.noContainers", (items) => {
    const running = items.filter((item) => item.State === "running").length;
    return {
      kind: "list",
      isStacked: true,
      summary: [
        { words: { key: "widget.running", count: running }, tone: "ok" },
        {
          words: { key: "widget.stopped", count: items.length - running },
          tone: "neutral",
        },
      ],
      rows: items.slice(0, 24).map((item) => ({
        dot: containerTone(item.StateIcon) as Tone,
        ..._link(item.URL, item.Name),
        meta: [String(item.StateText || item.State || "")],
      })),
    };
  });

const _stories = (
  items: any[],
  limit: number,
  toRow: (item: any) => Row,
): Body => ({
  kind: "list",
  isStacked: true,
  rows: items.slice(0, limit).map(toRow),
});

const _meta = (...parts: (Words | false | undefined)[]): Words[] =>
  parts.filter(Boolean) as Words[];

const _at = (date: unknown): Words | false =>
  date ? { at: String(date) } : false;

const _counted = (key: string, count: unknown): Words | false =>
  Boolean(count) && { key, vars: { count: num(count) } };

const posts: Shaper = (data, image) =>
  _list(data.Posts, "widget.noPosts", (items) =>
    _stories(items, 12, (post) => ({
      image: image(post.ThumbnailUrl),
      ..._link(post.TargetUrl || post.DiscussionUrl, post.Title),
      meta: _meta(
        post.TargetUrlDomain,
        _counted("widget.points", post.Score),
        _counted("widget.comments", post.CommentCount),
        _at(post.TimePosted),
      ),
    })),
  );

const feed: Shaper = (data, image) =>
  _list(data.Items, "widget.noItems", (items) =>
    _stories(items, 12, (item) => ({
      image: image(item.ImageURL),
      ..._link(item.Link, item.Title),
      meta: _meta(item.ChannelName, _at(item.PublishedAt)),
    })),
  );

const videos: Shaper = (data, image) =>
  _list(data.Videos, "widget.noVideos", (items) =>
    _stories(items, 10, (video) => ({
      image: image(video.ThumbnailUrl),
      ..._link(video.Url, video.Title),
      meta: _meta(video.Author, _at(video.TimePosted)),
    })),
  );

const releases: Shaper = (data) =>
  _list(data.Releases, "widget.noReleases", (items) => ({
    kind: "list",
    rows: items.slice(0, 12).map((release) => {
      const date = _at(release.TimeReleased || release.PublishedAt);
      return {
        ..._link(
          release.NotesUrl || release.Url,
          release.Name || release.Repository,
        ),
        value: String(release.Version || ""),
        side: date ? [{ words: date }] : [],
      };
    }),
  }));

const watches: Shaper = (data) =>
  _list(data.ChangeDetections, "widget.noWatches", (items) => ({
    kind: "list",
    rows: items.slice(0, 12).map((watch) => {
      const date = _at(watch.LastChanged);
      return {
        ..._link(watch.DiffURL, watch.Title),
        side: date ? [{ words: date }] : [],
      };
    }),
  }));

const _cell = (value: unknown): string => String(value);

const _table = (label: string, rows: any[]) => {
  const columns = Object.keys(rows[0] || {})
    .filter((key) => isScalar(rows[0][key]))
    .slice(0, 3);
  if (columns.length === 0) return null;
  return {
    label,
    columns,
    rows: rows
      .slice(0, 8)
      .map((row) => columns.map((column) => _cell(row[column]))),
  };
};

const generic: Shaper = (data) => {
  const tiles: { label: string; value: string }[] = [];
  const groups: {
    label: string;
    text?: string;
    columns?: string[];
    rows?: string[][];
  }[] = [];
  const walk = (value: unknown, path: string, depth: number): void => {
    if (depth > 2 || value == null) return;
    if (isScalar(value)) {
      const shown =
        typeof value === "number"
          ? num(value, Number.isInteger(value) ? 0 : 2)
          : _cell(value);
      tiles.push({ label: path, value: shown });
      return;
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return;
      if (value.every(isScalar)) {
        groups.push({ label: path, text: value.slice(0, 12).join(", ") });
        return;
      }
      const table = _table(path, value);
      if (table) groups.push(table);
      return;
    }
    for (const [key, nested] of Object.entries(value as object)) {
      walk(nested, path ? `${path}.${key}` : key, depth + 1);
    }
  };
  walk(data, "", 0);
  if (!tiles.length && !groups.length) return _empty("widget.nothingToShow");
  return { kind: "generic", tiles: tiles.slice(0, 8), groups };
};

const SHAPERS: Record<string, Shaper> = {
  "server-stats": servers,
  weather,
  markets,
  stocks: markets,
  monitor,
  "docker-containers": containers,
  "docker-controller": containers,
  "hacker-news": posts,
  reddit: posts,
  lobsters: posts,
  rss: feed,
  "change-detection": watches,
  videos,
  releases,
};

export const isPickable = ({ type, error, data }: Source): boolean =>
  !EXCLUDED_TYPES.has(type) && Boolean(error || SHAPERS[type] || data);

export const shape = ({ type, error, data }: Source, image: Image): Body => {
  if (error) return { kind: "error", text: String(error) };
  if (!data) return _empty("widget.noData");
  try {
    return (SHAPERS[type] || generic)(data, image);
  } catch {
    return { kind: "error", text: { key: "widget.broken" } };
  }
};
