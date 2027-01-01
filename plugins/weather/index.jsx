import {
  Accordion,
  Card,
  Grid,
  Icon,
  List,
  Notice,
  Stat,
  extension,
  raw,
} from "degoog";
import { getForecast } from "./forecast.ts";

const WINDS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW",
];
const ICONS = [
  [[0, 1], "sun"],
  [[51, 57], "droplet"],
  [[61, 67], "cloud-rain"],
  [[71, 77], "snowflake"],
  [[80, 82], "cloud-rain"],
  [[85, 86], "snowflake"],
  [[95, 99], "cloud-bolt"],
];

const _icon = (code) =>
  ICONS.find(([[from, to]]) => code >= from && code <= to)?.[1] ?? "cloud";
const _degrees = (value) => (value == null ? "-" : `${Math.round(value)}°`);
const _time = (at) => at?.slice(11, 16) ?? "-";
const _wind = (degrees) =>
  WINDS[Math.round(degrees / 22.5) % WINDS.length] ?? "";
const _distance = (metres) =>
  metres == null
    ? "-"
    : metres < 1000
      ? `${metres} m`
      : `${(metres / 1000).toFixed(1)} km`;
const _weekday = (date, locale) =>
  new Date(`${date}T12:00`).toLocaleDateString(locale, { weekday: "short" });

const Sky = ({ code }, { t }) => (
  <Icon name={_icon(code)} label={t(`codes.${code}`)} />
);

const Hour = ({ hour }, { t }) => (
  <div class="hour">
    <small>{_time(hour.time)}</small>
    <Sky code={hour.weather_code} />
    <strong>{_degrees(hour.temperature_2m)}</strong>
    {hour.precipitation > 0 && (
      <small>
        <bdi>
          {hour.precipitation.toFixed(1)} {t("script.mmSuffix")}
        </bdi>
      </small>
    )}
  </div>
);

const Day = ({ day }, { t, locale }) => (
  <Accordion
    title={
      <span class="weekday">
        <strong>{_weekday(day.time, locale)}</strong>
        <Sky code={day.weather_code} />
        <span>
          {_degrees(day.temperature_2m_max)} /{" "}
          {_degrees(day.temperature_2m_min)}
        </span>
        <span>
          <Icon name="droplet" label={t("now.rain")} />{" "}
          {day.precipitation_probability_max ?? "-"}%
        </span>
      </span>
    }
  >
    <Grid scroll label={t("script.hourlyAria")}>
      {day.hours.map((hour) => (
        <Hour hour={hour} />
      ))}
    </Grid>
  </Accordion>
);

const Forecast = ({ forecast: { place, now, units, days } }, { t }) => {
  const [today] = days;
  return (
    <>
      <h3>{place}</h3>
      <div class="sky">
        <Sky code={now.weather_code} />
        <div>
          <strong>
            {Math.round(now.temperature_2m)}
            {units.temperature_2m}
          </strong>{" "}
          {t(`codes.${now.weather_code}`)}
          <br />
          <small>
            {t("template.feelsPrefix")} {_degrees(now.apparent_temperature)} ·{" "}
            {t("template.highLabel")} {_degrees(today.temperature_2m_max)} /{" "}
            {t("template.lowLabel")} {_degrees(today.temperature_2m_min)}
          </small>
        </div>
      </div>
      <Grid columns={4}>
        <Stat
          icon="droplet"
          label={t("now.humidity")}
          value={`${now.relative_humidity_2m}%`}
        />
        <Stat
          icon="wind"
          label={t("now.wind")}
          value={`${Math.round(now.wind_speed_10m)} ${units.wind_speed_10m} ${_wind(now.wind_direction_10m)}`}
        />
        <Stat
          icon="gauge"
          label={t("now.pressure")}
          value={`${Math.round(now.surface_pressure)} ${units.surface_pressure}`}
        />
        <Stat
          icon="cloud"
          label={t("now.clouds")}
          value={`${now.cloud_cover}%`}
        />
        <Stat
          icon="eye"
          label={t("now.visibility")}
          value={_distance(now.visibility)}
        />
        <Stat
          icon="sun"
          label={t("now.uv")}
          value={today.uv_index_max?.toFixed(1)}
        />
        <Stat
          icon="cloud-sun"
          label={t("now.sunrise")}
          value={_time(today.sunrise)}
        />
        <Stat icon="moon" label={t("now.sunset")} value={_time(today.sunset)} />
      </Grid>
      <h4>
        {t("template.weekTitle")} <small>{t("template.weekHint")}</small>
      </h4>
      <Card class="week">
        <List
          items={days.map((day) => (
            <Day day={day} />
          ))}
        />
      </Card>
    </>
  );
};

const Usage = (_props, { t }) => (
  <>
    <p>{raw(t("usage.needCityLine1"))}</p>
    <p>{t("usage.needCityLine2")}</p>
  </>
);

export default extension({
  name: "Weather",
  description: "Shows weather information using Open-Meteo",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "defaultCity",
      label: "Default City",
      type: "text",
      placeholder: "London",
      description: "City to use when !weather is run without an argument",
    },
    {
      key: "fahrenheit",
      label: "Use Fahrenheit",
      type: "toggle",
      description: "Display temperature in °F instead of °C",
    },
  ],
  command: {
    trigger: "weather",
    aliases: ["wttr", "forecast"],
    naturalLanguagePhrases: ["what's the weather", "weather for", "weather"],
    execute: async (args, ctx) => {
      const city = args.trim() || ctx.settings.defaultCity;
      if (!city) return <Usage />;
      try {
        const forecast = await getForecast(city, ctx);
        if (!forecast)
          return (
            <Notice>
              {ctx.t("usage.notFoundBefore")} <strong>{city}</strong>
            </Notice>
          );
        return {
          title: `Weather - ${forecast.place}`,
          html: <Forecast forecast={forecast} />,
        };
      } catch (err) {
        console.warn("weather: no forecast", err);
        return (
          <Notice variant="error">
            {ctx.t("usage.fetchErrorBefore")} <strong>{city}</strong>.<br />
            {ctx.t("usage.errorDetails")} <code>{err.message}</code>
          </Notice>
        );
      }
    },
  },
});
