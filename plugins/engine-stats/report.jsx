import { Badge, Card, Grid, Icon, Stat } from "degoog";

const HEALTHY_FAIL_PCT = 5;
const SHAKY_FAIL_PCT = 25;

const COLUMNS = [
  ["Engine"],
  ["Runs", "fresh upstream calls / total including cache replays"],
  ["Fail", "share of fresh calls that errored"],
  ["Avg", "mean response time of fresh calls"],
  ["p50", "bucketed median"],
  ["p90", "bucketed 90th percentile"],
  ["p95", "bucketed 95th percentile"],
  ["Max", "slowest fresh call"],
  ["Results", "mean results per fresh call"],
  ["Empty", "share of successful calls returning nothing"],
  ["Cached", "share of runs served from cache"],
  ["Last error", "most recent failure in this window"],
];

const _ms = (value) => {
  if (value == null) return "-";
  return value >= 1000 ? `${(value / 1000).toFixed(2)}s` : `${value}ms`;
};

const _percent = (value) => `${value.toFixed(1)}%`;

const _percentile = (value, fresh) => {
  if (fresh === 0) return "-";
  return value == null ? "16s+" : _ms(value);
};

const _healthOf = (row) => {
  if (row.fresh === 0) return "idle";
  if (row.failRate >= SHAKY_FAIL_PCT) return "down";
  if (row.failRate >= HEALTHY_FAIL_PCT || row.zeroRate >= SHAKY_FAIL_PCT) return "shaky";
  return "healthy";
};

const _sum = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);

export const Heading = ({ windows, active, basePath }) => (
  <div class="es-header">
    <div class="es-heading">
      <span class="es-logo">
        <Icon name="gauge-high" />
      </span>
      <div class="es-heading-text">
        <span class="es-title">Engine stats</span>
        <span class="es-subtitle">last {active}</span>
      </div>
    </div>
    <div class="es-tabs">
      {windows.map((each) => (
        <a
          class={each === active ? "es-tab es-tab--on" : "es-tab"}
          href={`${basePath}/search?q=${encodeURIComponent(`!engine-stats ${each}`)}`}
        >
          {each}
        </a>
      ))}
    </div>
  </div>
);

export const Summary = ({ rows }) => (
  <Grid columns={4}>
    {[
      ["Engines", rows.length],
      ["Fresh calls", _sum(rows, "fresh")],
      ["Failures", _sum(rows, "errors")],
      ["Needs a look", rows.filter((row) => _healthOf(row) !== "healthy").length],
    ].map(([label, value]) => (
      <Card>
        <Stat label={label} value={value} />
      </Card>
    ))}
  </Grid>
);

const LastError = ({ error }) => {
  if (!error) return <span class="es-muted">-</span>;
  return (
    <span class="es-error" title={error.reason || undefined}>
      {error.status}
      {error.httpStatus ? ` ${error.httpStatus}` : ""}
    </span>
  );
};

const Row = ({ row }) => {
  const health = _healthOf(row);
  return (
    <tr class={`es-row es-row--${health}`}>
      <td class="es-engine">
        <span class={`es-dot es-dot--${health}`} />
        <span class="es-name">{row.name}</span>
        <span class="es-chips">
          {Object.entries(row.status)
            .filter(([status]) => status !== "ok")
            .sort((a, b) => b[1] - a[1])
            .map(([status, count]) => (
              <Badge>
                {status} {count}
              </Badge>
            ))}
        </span>
      </td>
      <td>
        {row.fresh}
        <span class="es-muted"> / {row.total}</span>
      </td>
      <td class="es-num es-fail">{_percent(row.failRate)}</td>
      <td class="es-num">{_ms(row.avgTime)}</td>
      <td class="es-num">{_percentile(row.p50, row.fresh)}</td>
      <td class="es-num">{_percentile(row.p90, row.fresh)}</td>
      <td class="es-num">{_percentile(row.p95, row.fresh)}</td>
      <td class="es-num">{_ms(row.maxTime)}</td>
      <td class="es-num">{row.avgResults == null ? "-" : row.avgResults.toFixed(1)}</td>
      <td class="es-num">{_percent(row.zeroRate)}</td>
      <td class="es-num es-muted">{_percent(row.cacheRate)}</td>
      <td>
        <LastError error={row.lastError} />
      </td>
    </tr>
  );
};

export const Table = ({ rows }) => {
  if (rows.length === 0) return <p class="es-empty">No engine runs recorded in this window yet.</p>;
  return (
    <div class="es-table-wrap">
      <table class="es-table">
        <thead>
          <tr>
            {COLUMNS.map(([label, hint]) => (
              <th title={hint}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row row={row} />
          ))}
        </tbody>
      </table>
    </div>
  );
};
