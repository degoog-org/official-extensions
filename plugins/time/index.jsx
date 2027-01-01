import { Notice, extension } from "degoog";

const TZ_MAP = {
  tokyo: "Asia/Tokyo",
  japan: "Asia/Tokyo",
  london: "Europe/London",
  uk: "Europe/London",
  "new york": "America/New_York",
  nyc: "America/New_York",
  "los angeles": "America/Los_Angeles",
  la: "America/Los_Angeles",
  chicago: "America/Chicago",
  paris: "Europe/Paris",
  berlin: "Europe/Berlin",
  sydney: "Australia/Sydney",
  dubai: "Asia/Dubai",
  singapore: "Asia/Singapore",
  mumbai: "Asia/Kolkata",
  india: "Asia/Kolkata",
  "hong kong": "Asia/Hong_Kong",
  beijing: "Asia/Shanghai",
  shanghai: "Asia/Shanghai",
  utc: "UTC",
  gmt: "UTC",
};

const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const GEOCODE_TTL_MS = 12 * 60 * 60 * 1000;
const GEOCODE_TIMEOUT_MS = 10000;
const MAX_PLACE_LENGTH = 100;
const FALLBACK_LOCALE = "en-GB";

const _canonicalZone = (tz) => {
  if (typeof tz !== "string" || !tz) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: tz }).resolvedOptions()
      .timeZone;
  } catch {
    return null;
  }
};

const _resolveTimeZone = (input) => {
  const key = input.trim().toLowerCase().replace(/\s+/g, " ");
  return TZ_MAP[key] ?? _canonicalZone(key.replace(/\s+/g, "_"));
};

const _lang = (locale) => {
  const lang = String(locale || "")
    .split("-")[0]
    .toLowerCase();
  return /^[a-z]{2,3}$/.test(lang) ? lang : "en";
};

const CLOCK = {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
};
const MARKS = Array.from({ length: 12 }, (_, hour) => hour * 30);

const _dateLocale = (locale) => {
  try {
    return (
      Intl.DateTimeFormat.supportedLocalesOf(locale || [])[0] || FALLBACK_LOCALE
    );
  } catch {
    return FALLBACK_LOCALE;
  }
};

const _geocode = async (place, { locale, fetch, useCache }) => {
  const lang = _lang(locale);
  const places = useCache("places", GEOCODE_TTL_MS);
  const key = `${lang}:${place.toLowerCase().replace(/\s+/g, " ")}`;
  const cached = await places.get(key);
  if (cached?.tz) return cached;

  const url = `${GEOCODE_URL}?name=${encodeURIComponent(place)}&count=1&language=${lang}&format=json`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
  const data = await res.json();
  const hit = Array.isArray(data?.results) ? data.results[0] : null;
  const tz = hit && _canonicalZone(hit.timezone);
  if (!tz) return null;
  const label = [
    ...new Set([hit.name, hit.admin1, hit.country].filter(Boolean)),
  ].join(", ");
  const entry = { tz, label };
  await places.set(key, entry, GEOCODE_TTL_MS);
  return entry;
};

const Usage = (_props, { t }) => (
  <>
    <p>
      {t("usage.label")} <code>!time &lt;city or timezone&gt;</code>
    </p>
    <p>
      {t("usage.examples")} <code>!time Tokyo</code>,{" "}
      <code>!time America/New_York</code>
    </p>
  </>
);

const Problem = ({ error, place }, { t }) => (
  <Notice variant={error === "lookupFailed" ? "error" : "info"}>
    {t(`errors.${error}`)} <strong>{place}</strong>
  </Notice>
);

const _clock = (now, zone, locale) => {
  const parts = new Intl.DateTimeFormat(locale, {
    ...CLOCK,
    timeZone: zone,
  }).formatToParts(now);
  const words = parts.map(({ value }) => value);
  const end = parts.findIndex(({ type }) => type === "minute") + 1;
  return [words.slice(0, end).join(""), words.slice(end).join("")];
};

const _angles = (now, zone) => {
  const [hour, minute] = _clock(now, zone, FALLBACK_LOCALE)[0]
    .split(":")
    .map(Number);
  return { hour: (hour % 12) * 30 + minute / 2, minute: minute * 6 };
};

const Face = ({ hour, minute }) => (
  <svg class="face" viewBox="-50 -50 100 100" aria-hidden="true">
    <circle r="48" />
    {MARKS.map((angle) => (
      <path
        d={angle % 90 ? "M0-42V-38" : "M0-42V-34"}
        transform={`rotate(${angle})`}
      />
    ))}
    <path class="hand" d="M0 6V-22" transform={`rotate(${hour})`} />
    <path class="hand" d="M0 6V-32" transform={`rotate(${minute})`} />
    <circle class="pin" r="3.5" />
  </svg>
);

const Clock = ({ zone, place }, { locale }) => {
  const now = new Date();
  const dateLocale = _dateLocale(locale);
  const zoneLabel = zone.replace(/_/g, " ");
  const [time, seconds] = _clock(now, zone, dateLocale);
  return (
    <div class="clock">
      <Face {..._angles(now, zone)} />
      <div>
        <h3>{place || zoneLabel}</h3>
        <p class="time">
          {time}
          <small>{seconds}</small>
        </p>
        <p>
          {now.toLocaleDateString(dateLocale, {
            timeZone: zone,
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
        {place && <small>{zoneLabel}</small>}
      </div>
    </div>
  );
};

export default extension({
  name: "Time",
  description:
    "Show current time in a timezone or city. Places it does not know are looked up with Open-Meteo geocoding.",
  isClientExposed: false,
  command: {
    trigger: "time",
    aliases: ["tz", "clock"],
    naturalLanguagePhrases: [
      "what time is it in",
      "time in",
      "current time in",
      "what's the time in",
    ],
    respectRateLimiting: true,
    execute: async (args, ctx) => {
      const place = args
        .trim()
        .replace(/[?.,!]+$/, "")
        .trim();
      if (!place) return <Usage />;

      let zone = _resolveTimeZone(place);
      let found = "";
      if (!zone) {
        if (place.length > MAX_PLACE_LENGTH)
          return <Problem error="unknown" place={place} />;
        try {
          const hit = await _geocode(place, ctx);
          if (!hit) return <Problem error="unknown" place={place} />;
          zone = hit.tz;
          found = hit.label;
        } catch (err) {
          console.warn("time: geocoding lookup failed", err);
          return <Problem error="lookupFailed" place={place} />;
        }
      }
      return {
        title: `${ctx.t("name")}: ${found || zone.replace(/_/g, " ")}`,
        html: <Clock zone={zone} place={found} />,
      };
    },
  },
});
