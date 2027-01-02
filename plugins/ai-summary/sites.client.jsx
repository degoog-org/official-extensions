import { Button, Card, Grid, Icon } from "degoog";
import { citedIn, nameOf } from "./rich.client.js";

const STACKED = 3;

export const sitesLabel = (count, t) =>
  t(count === 1 ? "site" : "sites", { n: count });

const Favicon = ({ source, size }) =>
  source.favicon ? (
    <img
      src={source.favicon}
      alt=""
      width={size}
      height={size}
      loading="lazy"
    />
  ) : null;

const Bubble = ({ source }) =>
  source.favicon ? (
    <Favicon source={source} size="18" />
  ) : (
    <b aria-hidden="true">{nameOf(source)[0].toUpperCase()}</b>
  );

export const SitesButton = (
  { sources, hasLetters, isOpen, onClick },
  { t },
) => (
  <Button class="ai-sites" aria-expanded={String(isOpen)} onClick={onClick}>
    <span class="ai-stack">
      {sources
        .filter(({ favicon }) => favicon || hasLetters)
        .slice(0, STACKED)
        .map((source) => (
          <Bubble source={source} />
        ))}
    </span>
    {sitesLabel(sources.length, t)}
    <Icon name={isOpen ? "caret-up" : "caret-down"} />
  </Button>
);

export const SiteCard = ({ source, children }) => (
  <Card
    class="ai-site"
    href={source.url}
    title={<span>{source.title || nameOf(source)}</span>}
    above={
      <>
        <Favicon source={source} size="14" /> {nameOf(source)}
      </>
    }
  >
    {children}
  </Card>
);

const _marks = ({ read, found, cited }, t) =>
  [
    read ? t("source-read") : found && t("source-found"),
    cited && t("source-cited"),
  ]
    .filter(Boolean)
    .join(" · ");

export const SiteStrip = ({ sources }, { t }) => (
  <Grid scroll label={t("sources")} class="ai-strip">
    {sources.map((source) => (
      <SiteCard source={source}>
        {_marks(source, t) ? <small>{_marks(source, t)}</small> : null}
      </SiteCard>
    ))}
  </Grid>
);

export const sitesOf = ({ results, status, text }, sources) => {
  const cited = status === "done" ? citedIn(text) : new Set();
  const sites = new Map();
  for (const { key, sources: touched } of results) {
    for (const { i } of Array.isArray(touched) ? touched : []) {
      const source = sources.find(({ index }) => index === Number(i));
      if (!source) continue;
      const site = sites.get(i) ?? { ...source, cited: cited.has(Number(i)) };
      sites.set(i, {
        ...site,
        read: site.read || key === "tool-read",
        found: site.found || key === "tool-search",
      });
    }
  }
  return [...sites.values()];
};
