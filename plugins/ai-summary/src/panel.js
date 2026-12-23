import { createHash } from "node:crypto";
import { hostOf } from "./sources.js";

export const MAX_SOURCES = 6;

const STACK_LIMIT = 3;

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const buildSources = (results, signFaviconUrl) =>
  results.slice(0, MAX_SOURCES).map((r, i) => ({
    index: i + 1,
    title: r.title || "",
    url: r.url,
    snippet: r.snippet || "",
    host: hostOf(r.url),
    favicon: signFaviconUrl ? signFaviconUrl(r.url) : "",
  }));

export const buildUserPrompt = (query, sources) => {
  const block = sources
    .map((s) => `[${s.index}] ${s.title}${s.host ? ` (${s.host})` : ""}\n${s.snippet}`)
    .join("\n\n");
  return `Query: ${query.trim()}\n\nSearch results:\n${block}`;
};

export const summaryCacheKey = (query, results) => {
  const fp = results
    .slice(0, MAX_SOURCES)
    .map((r) => `${r.url}\n${r.snippet}`)
    .join("\n\n");
  const hash = createHash("sha256").update(fp).digest("hex").slice(0, 24);
  return `${query.trim().toLowerCase()}|${hash}`;
};

const iconHtml = (favicon, cls, size) =>
  favicon
    ? `<img class="${cls}" src="${escapeHtml(favicon)}" alt="" width="${size}" height="${size}" loading="lazy">`
    : "";

const stackHtml = (sources) =>
  sources
    .filter((s) => s.favicon)
    .slice(0, STACK_LIMIT)
    .map((s) => iconHtml(s.favicon, "glance-ai-stack-icon", 18))
    .join("");

const railCard = (s, newTab) =>
  `<a class="glance-ai-rail-card" href="${escapeHtml(s.url)}" target="_blank" rel="${newTab ? "noopener noreferrer" : "noopener"}">` +
  '<span class="glance-ai-rail-head">' +
  iconHtml(s.favicon, "glance-ai-rail-icon", 14) +
  `<span class="glance-ai-rail-host">${escapeHtml(s.host || s.url)}</span>` +
  "</span>" +
  `<span class="glance-ai-rail-title">${escapeHtml(s.title || s.host || s.url)}</span>` +
  "</a>";

const countLabel = (t, n) =>
  n === 1 ? t("ai-summary-slot.site", { n }) : t("ai-summary-slot.sites", { n });

const titleHtml = (t) =>
  '<div class="glance-ai-title">' +
  '<i class="fa-solid fa-robot" aria-hidden="true"></i>' +
  `<span>${escapeHtml(t("ai-summary-slot.badge"))}</span>` +
  "</div>";

const toggleHtml = (t, sources, hidden = false) =>
  `<button class="glance-ai-sources-toggle" type="button" aria-expanded="false"${hidden ? " hidden" : ""}>` +
  `<span class="glance-ai-stack">${stackHtml(sources)}</span>` +
  `<span class="glance-ai-sources-label">${escapeHtml(countLabel(t, sources.length))}</span>` +
  "</button>";

const railHtml = (sources, newTab, cls = "glance-ai-rail") =>
  `<div class="${cls}" hidden>${sources.map((s) => railCard(s, newTab)).join("")}</div>`;

const turnTemplateHtml = (t) =>
  '<template class="glance-ai-turn-template">' +
  '<div class="glance-ai-turn">' +
  '<div class="glance-ai-turn-head" hidden>' +
  '<span class="glance-ai-activity"></span>' +
  toggleHtml(t, [], true) +
  "</div>" +
  railHtml([], false, "glance-ai-rail glance-ai-rail--turn") +
  '<div class="glance-ai-reply"></div>' +
  "</div>" +
  "</template>";

export const sourcesHtml = (t, sources, newTab = false) => {
  const title = titleHtml(t);
  if (!sources.length) return `<div class="glance-ai-head">${title}</div>`;
  return `<div class="glance-ai-head">${title}${toggleHtml(t, sources)}</div>${railHtml(sources, newTab)}`;
};

const askHtml = '<button class="glance-ai-ask" type="button">{{ t:ai-summary-slot.summarize }}</button>';

export const buildPanelHtml = (
  t,
  query,
  sources,
  hideOnError,
  enableInputStyling,
  openLinksInNewTab,
  waiting = false,
) => {
  const sourcesJson = JSON.stringify(
    sources.map((s) => ({ i: s.index, u: s.url, t: s.title, h: s.host, s: s.snippet, f: s.favicon })),
  );
  const inputWrapClass = enableInputStyling
    ? "glance-ai-input-wrap glance-ai-input-wrap--styled"
    : "glance-ai-input-wrap";
  return (
    '<div class="glance-ai degoog-panel degoog-panel--slot degoog-panel--slot-body-padded degoog-vstack"' +
    (waiting ? ` tabindex="-1" role="region" aria-label="${escapeHtml(t("ai-summary-slot.badge"))}"` : "") +
    ` data-stream="${waiting ? "0" : "1"}" data-query="${escapeHtml(query)}"` +
    ` data-hide-on-error="${hideOnError ? "1" : "0"}"` +
    ` data-new-tab="${openLinksInNewTab ? "1" : "0"}"` +
    ` data-sources="${escapeHtml(sourcesJson)}">` +
    sourcesHtml(t, sources, openLinksInNewTab) +
    (waiting ? askHtml : "") +
    `<div class="glance-ai-summary-wrap"${waiting ? " hidden" : ""}>` +
    '<div class="glance-ai-body glance-ai-body--clamped">' +
    '<div class="glance-snippet glance-ai-stream degoog-text degoog-text--md" data-state="pending">' +
    '<div class="skeleton-glance glance-ai-skeleton" aria-hidden="true">' +
    '<div class="skeleton-line skeleton-line--snippet"></div>' +
    '<div class="skeleton-line skeleton-line--snippet"></div>' +
    '<div class="skeleton-line skeleton-line--snippet-short"></div>' +
    "</div>" +
    "</div>" +
    "</div>" +
    '<button class="glance-ai-expand" type="button">{{ t:ai-summary-slot.read-more }}</button>' +
    "</div>" +
    '<div class="glance-ai-chat" hidden>' +
    '<div class="glance-ai-messages"></div>' +
    turnTemplateHtml(t) +
    `<div class="${inputWrapClass}">` +
    '<textarea class="glance-ai-input degoog-input degoog-input--chat" placeholder="{{ t:ai-summary-slot.follow-up-placeholder }}" rows="1"></textarea>' +
    "</div>" +
    "</div>" +
    '<button class="glance-ai-collapse" type="button" hidden>{{ t:ai-summary-slot.show-less }}</button>' +
    "</div>"
  );
};
