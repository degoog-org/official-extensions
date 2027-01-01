const NUMBERS =
  "(?:\\[[ \\t]*N?\\d+(?:(?:[,\\s]+N?|N)\\d+)*[ \\t]*\\]|【[ \\t]*\\d+(?:[,\\s]+\\d+)*[ \\t]*(?:†[^【】\\n]*)?】)";
const CITED = new RegExp(`${NUMBERS}(?:[ \\t]*,?[ \\t]*${NUMBERS})*`, "g");
const STRAY_CITE = /(^|[^\w\]])[ \t]*\[(?:N|S\d+)\][ \t]*(?=(.?))/gm;
const INNER_TAG =
  /<\|inner_prefix\|>[\s\S]*?(?:<\|inner_suffix\|>\s*(?:\{[\s\S]*\}\s*$)?|$)|<\|[a-z_]+\|>/g;
const TOOL_MARKUP = /<tool_call(?:\s[^>]*)?>[\s\S]*?(?:<\/tool_call>|$)/gi;
const HIGHLIGHT = /==([^=]+)==/g;
const HIGHLIGHT_MAX = 200;
const CODE =
  /(?<=^|\n)[ \t]*(([`~])\2{2,})[\s\S]*?(?:\n[ \t]*\1\2*[ \t]*(?=\n|$)|$)|(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\3(?!`)/g;
const KEPT = /\uE000(\d+)\uE001/g;
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

const _escape = (text) => text.replace(/[&<>"]/g, (sign) => ENTITIES[sign]);

const _dropStrayCites = (text) =>
  text.replace(STRAY_CITE, (_all, before, next) => {
    const kept = /^$|\s/.test(before) ? before : `${before} `;
    return /^$|[.,;:!?)\n]/.test(next) ? kept.trimEnd() : kept;
  });

const _outsideCode = (text, change) => {
  const codes = [];
  const sheltered = text.replace(
    CODE,
    (code) => `\uE000${codes.push(code) - 1}\uE001`,
  );
  const restore = (part) =>
    part.replace(KEPT, (mark, index) => codes[index] ?? mark);
  return restore(change(sheltered, restore));
};

const _highlight = (text) =>
  _outsideCode(text, (safe, restore) =>
    safe.replace(HIGHLIGHT, (_all, inner) => {
      const full = restore(inner);
      return full.length <= HIGHLIGHT_MAX && !full.includes("\n")
        ? `<mark>${inner}</mark>`
        : inner;
    }),
  );

const _numbersIn = (text) =>
  (text.replace(/†[^】]*/g, "").match(/\d+/g) ?? []).map(Number);

export const citedIn = (text) =>
  new Set((text.replace(CODE, "").match(CITED) ?? []).flatMap(_numbersIn));

export const nameOf = ({ host, url }) => host || url;

export const pickSources = (sources, numbers) => {
  const sites = new Map();
  for (const number of numbers) {
    const source = sources.find(({ index }) => index === number);
    if (source && !sites.has(nameOf(source))) sites.set(nameOf(source), source);
  }
  return [...sites.values()];
};

const _chip = ([first, ...others], numbers) => {
  const icon = first.favicon
    ? `<img src="${_escape(first.favicon)}" alt="" width="14" height="14">`
    : "";
  const more = others.length ? `<small>+${others.length}</small>` : "";
  return `<button type="button" class="ai-cite" data-cites="${numbers.join(",")}">${icon}<span>${_escape(nameOf(first))}</span>${more}</button>`;
};

const _cite = (text, sources) =>
  _outsideCode(text, (safe) =>
    safe.replace(CITED, (run) => {
      const numbers = _numbersIn(run);
      const picked = pickSources(sources, numbers);
      return picked.length ? _chip(picked, numbers) : run;
    }),
  );

const LOADS = "img, picture, source, video, audio, input";
const LOADING_ATTRIBUTES = ["style", "srcset", "background"];

const _tidy = (html, icons, opensTabs) => {
  const page = document.createElement("template");
  page.innerHTML = html;
  for (const node of page.content.querySelectorAll("*")) {
    LOADING_ATTRIBUTES.forEach((name) => node.removeAttribute(name));
    if (node.matches(LOADS) && !icons.includes(node.getAttribute("src")))
      node.remove();
    if (opensTabs && node.matches("a[href]"))
      Object.assign(node, { target: "_blank", rel: "noopener noreferrer" });
  }
  return page.innerHTML;
};

export const richHtml = (text, sources, opensTabs) => {
  const clean = _dropStrayCites(
    text.replace(INNER_TAG, "").replace(TOOL_MARKUP, ""),
  );
  const html = window.__degoogMd.block(_cite(_highlight(clean), sources));
  const icons = sources.map(({ favicon }) => favicon).filter(Boolean);
  return _tidy(html, icons, opensTabs);
};
