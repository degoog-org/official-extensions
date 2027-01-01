const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const UNITS = [[DAY, "day"], [HOUR, "hour"], [MINUTE, "minute"]];

export const ago = (date, locale) => {
  if (!date) return "";
  const passed = Date.now() - new Date(date).getTime();
  if (passed >= 7 * DAY) return new Date(date).toLocaleDateString(locale, { month: "short", day: "numeric" });
  const [size, unit] = UNITS.find(([each]) => passed >= each) ?? [1000, "second"];
  const count = unit === "second" ? 0 : -Math.floor(passed / size);
  return new Intl.RelativeTimeFormat(locale, { numeric: count ? "always" : "auto", style: "narrow" }).format(count, unit);
};
