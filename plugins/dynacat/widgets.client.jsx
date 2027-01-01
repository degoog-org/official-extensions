import { Badge, Card, Grid, Image, List, Notice, Stat, Table } from "degoog";

const _say = (words, { t, ago }) => {
  if (typeof words === "string") return words;
  if (words.at) return ago(words.at);
  return t(
    words.key,
    words.vars ??
      (words.count === undefined ? {} : { count: String(words.count) }),
  );
};

const Pill = ({ tone, children }) => (
  <Badge class={`dynacat-pill dynacat-tone-${tone}`}>{children}</Badge>
);

const Empty = ({ note }, { t }) => <List items={[]} empty={t(note)} />;

const Meter = ({ meter }, ctx) => (
  <div class="dynacat-meter">
    <small class="dynacat-split">
      <span class="dynacat-cut">{_say(meter.label, ctx)}</span>
      <span class="dynacat-cut">
        {meter.detail} <b>{meter.pct}%</b>
      </span>
    </small>
    <div class="dynacat-track">
      <div
        class={`dynacat-fill dynacat-tone-${meter.tone}`}
        style={`width: ${meter.pct}%`}
      />
    </div>
  </div>
);

const Server = ({ server }, ctx) => {
  if (server.down)
    return (
      <div class="dynacat-server">
        <Pill tone="bad">{_say(server.down, ctx)}</Pill>
      </div>
    );
  return (
    <div class="dynacat-server">
      <div class="dynacat-split">
        <strong>{server.name}</strong>
        <small>
          {[
            server.platform,
            server.uptime && ctx.t("widget.uptime", { time: server.uptime }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </div>
      {server.meters.map((meter) => (
        <Meter meter={meter} />
      ))}
    </div>
  );
};

const Weather = ({ body }, { t }) => {
  const condition = t(`weather.${body.code}`);
  const tip = (column) =>
    [
      column.isNow && t("widget.now"),
      column.label,
      `${column.temperature}°`,
      column.isRain && t("widget.rain"),
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <div class="dynacat-weather">
      <div class="dynacat-weather-now">
        <span class="dynacat-temperature">{body.temperature}°</span>
        <div class="dynacat-lines">
          <strong>
            {condition === `weather.${body.code}` ? "" : condition}
          </strong>
          <small>{body.place}</small>
          <small>{t("widget.feels", { temperature: body.feels })}</small>
        </div>
      </div>
      <div class="dynacat-chart">
        {body.columns.map((column) => (
          <div
            class={
              column.isNow
                ? "dynacat-column dynacat-column--now"
                : "dynacat-column"
            }
          >
            <span class="dynacat-tip">{tip(column)}</span>
            <div class="dynacat-column-track">
              <div
                class={
                  column.isRain
                    ? "dynacat-bar dynacat-bar--rain"
                    : "dynacat-bar"
                }
                style={`height: ${column.height}%`}
              />
            </div>
            <small>{column.isNow ? t("widget.now") : ""}</small>
          </div>
        ))}
      </div>
    </div>
  );
};

const Row = ({ row, isStacked }, ctx) => (
  <li class={isStacked ? "dynacat-row dynacat-row--stacked" : "dynacat-row"}>
    {row.dot ? <span class={`dynacat-dot dynacat-tone-${row.dot}`} /> : null}
    {row.image ? (
      <Image class="dynacat-thumb" src={row.image} width={52} height={36} />
    ) : null}
    <div class="dynacat-lines">
      {row.href ? (
        <a
          class="dynacat-title"
          href={row.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {row.title}
        </a>
      ) : (
        <span class="dynacat-title">{row.title}</span>
      )}
      {row.meta ? (
        <small class="dynacat-cut">
          {row.meta
            .map((part) => _say(part, ctx))
            .filter(Boolean)
            .join(" · ")}
        </small>
      ) : null}
    </div>
    {row.spark ? (
      <svg
        class={`dynacat-spark dynacat-tone-${row.spark.tone}`}
        viewBox="0 0 100 50"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <polyline
          points={row.spark.points}
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
      </svg>
    ) : null}
    {row.value !== undefined ? (
      <span class="dynacat-value">{row.value}</span>
    ) : null}
    {row.side?.map(({ words, tone }) => (
      <small
        class={tone ? `dynacat-side dynacat-tone-${tone}` : "dynacat-side"}
      >
        {_say(words, ctx)}
      </small>
    ))}
    {row.pill ? <Pill tone={row.pill.tone}>{row.pill.text}</Pill> : null}
  </li>
);

const Items = ({ body }, ctx) => (
  <>
    {body.summary ? (
      <div class="dynacat-summary">
        {body.summary.map(({ words, tone }) => (
          <Pill tone={tone}>{_say(words, ctx)}</Pill>
        ))}
      </div>
    ) : null}
    <ul class="dynacat-list">
      {body.rows.map((row) => (
        <Row row={row} isStacked={body.isStacked} />
      ))}
    </ul>
  </>
);

const Generic = ({ body }) => (
  <>
    {body.tiles.length ? (
      <Grid columns={4} min="6rem">
        {body.tiles.map(({ label, value }) => (
          <Stat label={label} value={value} />
        ))}
      </Grid>
    ) : null}
    {body.groups.map((group) => (
      <div class="dynacat-group">
        <small>{group.label}</small>
        {group.rows ? (
          <Table
            label={group.label}
            columns={group.columns}
            rows={group.rows}
          />
        ) : (
          <p>{group.text}</p>
        )}
      </div>
    ))}
  </>
);

const Body = ({ body }, ctx) => {
  switch (body.kind) {
    case "error":
      return <Notice variant="error">{_say(body.text, ctx)}</Notice>;
    case "servers":
      return body.servers.map((server) => <Server server={server} />);
    case "weather":
      return <Weather body={body} />;
    case "list":
      return <Items body={body} />;
    case "generic":
      return <Generic body={body} />;
    default:
      return <Empty note={body.note} />;
  }
};

const Widget = ({ card }) => (
  <Card
    class={`dynacat-card dynacat-card--${card.size}`}
    data-span={card.span}
    title={
      <>
        {card.title} <small>{card.type}</small>
      </>
    }
  >
    <div class="dynacat-body">
      <Body body={card.body} />
    </div>
  </Card>
);

export const Widgets = ({ cards, empty }) => (
  <Grid columns={4} min="15.5rem" class="dynacat-grid" empty={empty}>
    {cards.map((card) => (
      <Widget key={card.key} card={card} />
    ))}
  </Grid>
);
