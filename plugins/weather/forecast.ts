const GEOCODING = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 10_000;
const CACHE_MS = 10 * 60_000;
const DAYS = 7;
const NOW =
  "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,cloud_cover,visibility";
const DAILY =
  "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max";
const HOURLY = "temperature_2m,weather_code,precipitation";

const _get = async (fetch, address, query) => {
  const response = await fetch(`${address}?${new URLSearchParams(query)}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`${new URL(address).host} answered ${response.status}`);
  return response.json();
};

const _rows = ({ time = [], ...columns } = {}) =>
  time.map((at, i) => ({
    time: at,
    ...Object.fromEntries(
      Object.entries(columns).map(([name, values]) => [name, values[i]]),
    ),
  }));

const _load = async (city, { fetch, settings, locale }) => {
  const { results } = await _get(fetch, GEOCODING, {
    name: city,
    count: 1,
    language: locale?.slice(0, 2) ?? "en",
    format: "json",
  });
  if (!results?.length) return null;
  const [{ name, country, latitude, longitude }] = results;
  const {
    current,
    current_units: units,
    daily,
    hourly,
  } = await _get(fetch, FORECAST, {
    latitude,
    longitude,
    current: NOW,
    daily: DAILY,
    hourly: HOURLY,
    temperature_unit: settings.fahrenheit ? "fahrenheit" : "celsius",
    timezone: "auto",
    forecast_days: DAYS,
  });
  const hours = _rows(hourly);
  return {
    place: [name, country].filter(Boolean).join(", "),
    now: current,
    units,
    days: _rows(daily).map((day) => ({
      ...day,
      hours: hours.filter(({ time }) => time.startsWith(day.time)),
    })),
  };
};

export const getForecast = async (city, ctx) => {
  const cache = ctx.useCache("forecast", CACHE_MS);
  const key = [city.toLowerCase(), ctx.locale, ctx.settings.fahrenheit].join(
    "|",
  );
  const known = await cache.get(key);
  if (known) return known;
  const forecast = await _load(city, ctx);
  if (forecast) await cache.set(key, forecast);
  return forecast;
};
