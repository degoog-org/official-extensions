import { Grid, Image } from "degoog";

export const words = (t) => (key, values) =>
  t(`tmdb-slot.screen.${key}`, values);

const Tile = ({ open, href, image, name, line, badge, isThis }) => (
  <a
    class={isThis ? "screen-tile screen-tile-this" : "screen-tile"}
    href={href}
    target="_blank"
    rel="noopener"
    data-open={open}
    aria-current={isThis ? "true" : undefined}
  >
    <span class="screen-frame">
      <Image
        class="screen-picture"
        src={image}
        fallback={name.trim().charAt(0).toUpperCase()}
      />
      {badge ? (
        <img class="screen-badge" src={badge.image} alt={badge.label} />
      ) : null}
    </span>
    <b>
      <bdi>{name}</bdi>
    </b>
    {line ? (
      <small>
        <bdi>{line}</bdi>
      </small>
    ) : null}
  </a>
);

export const Failed = (_props, { t }) => (
  <p role="alert">{words(t)("failed")}</p>
);

export const Tiles = ({ tiles, label, shape = "tall", waiting }) => (
  <Grid
    scroll
    label={label}
    waiting={waiting}
    class={`screen-row screen-row-${shape}`}
  >
    {tiles?.map((tile) => (
      <Tile key={tile.href} {...tile} />
    ))}
  </Grid>
);

const STEPS = { ArrowRight: 1, ArrowLeft: -1 };

const _nextRow = (cells, from, isDown) => {
  const here = from.getBoundingClientRect();
  const away = (cell) => {
    const there = cell.getBoundingClientRect();
    const down = isDown ? there.top - here.top : here.top - there.top;
    return down < 1 ? Infinity : down * 100 + Math.abs(there.left - here.left);
  };
  const best = cells.toSorted((a, b) => away(a) - away(b))[0];
  return away(best) === Infinity ? null : best;
};

export const stepCells = (event) => {
  const from = event.target.closest("[data-cell]");
  if (!from || event.altKey || event.ctrlKey || event.metaKey) return;
  const cells = [...event.currentTarget.querySelectorAll("[data-cell]")];
  const isRtl = getComputedStyle(from).direction === "rtl";
  const step = STEPS[event.key] * (isRtl ? -1 : 1);
  const next = step
    ? cells[cells.indexOf(from) + step]
    : ["ArrowDown", "ArrowUp"].includes(event.key) &&
      _nextRow(cells, from, event.key === "ArrowDown");
  if (!next) return;
  event.preventDefault();
  next.focus();
};

export const whenSeen = (target, act) => {
  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    act();
  });
  watcher.observe(target);
  return () => watcher.disconnect();
};
