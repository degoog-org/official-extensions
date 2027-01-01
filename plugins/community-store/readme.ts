import { webAddress, type Item } from "./catalog.ts";

const HOSTS = ["raw.githubusercontent.com", "codeberg.org", "gitlab.com"];
const PATIENCE = 8000;
const LONGEST = 200_000;
const MOST_NODES = 4000;
const DEEPEST = 20;
const DAY = 24 * 3600_000;

const KEPT = new Set(
  "h1 h2 h3 h4 h5 h6 p ul ol li a img code pre strong b em i del s table thead tbody tr th td blockquote br hr kbd sub sup details summary".split(
    " ",
  ),
);
const EMPTY = new Set(["img", "br", "hr"]);
const DROPPED =
  "script, style, iframe, object, embed, svg, math, template, noscript, textarea, title, select, head, form, video, audio";
const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

export type Node = string | [string, Record<string, string>, Node[]];

const _decoded = (text: string): string =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, ten, hex, name) => {
    if (name) return NAMED[name.toLowerCase()] ?? whole;
    const code = ten ? Number(ten) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

const _shownAs = (tag: string): string => {
  if (!/^h[1-6]$/.test(tag)) return tag;
  return Number(tag[1]) < 3 ? "h3" : "h4";
};

const _given = (
  tag: string,
  element,
  item: Item,
  ctx,
): Record<string, string> => {
  const read = (name: string) => _decoded(element.getAttribute(name) ?? "");
  if (tag === "a") {
    const href = read("href");
    const url = href.startsWith("#") ? "" : webAddress(href, `${item.source}/`);
    return url ? { href: url } : {};
  }
  if (tag !== "img") return {};
  const src = webAddress(read("src"), item.readme);
  return { src: src && ctx.signProxyUrl(src), alt: read("alt").slice(0, 200) };
};

const _tree = async (html: string, item: Item, ctx): Promise<Node[]> => {
  const root: Node[] = [];
  const open = [root];
  let count = 0;
  let ignored = 0;
  const rewriter = new HTMLRewriter()
    .on(DROPPED, {
      element(element) {
        if (element.selfClosing || !element.canHaveContent) return;
        ignored += 1;
        element.onEndTag(() => {
          ignored -= 1;
        });
      },
    })
    .on("*", {
      element(element) {
        const tag = element.tagName.toLowerCase();
        count += 1;
        const isTooMuch = count > MOST_NODES || open.length > DEEPEST;
        if (ignored || isTooMuch || !KEPT.has(tag)) return;
        const inside: Node[] = [];
        open
          .at(-1)!
          .push([_shownAs(tag), _given(tag, element, item, ctx), inside]);
        if (EMPTY.has(tag)) return;
        open.push(inside);
        element.onEndTag(() => {
          const place = open.indexOf(inside);
          if (place > 0) open.length = place;
        });
      },
    })
    .onDocument({
      text({ text }) {
        if (text && !ignored && count <= MOST_NODES)
          open.at(-1)!.push(_decoded(text));
      },
    });
  await rewriter.transform(new Response(html)).text();
  return root;
};

const _withoutTitle = (nodes: Node[], { name }: Item): Node[] => {
  const place = nodes.findIndex(
    (node) => typeof node !== "string" || node.trim(),
  );
  const [tag, , inside] = Array.isArray(nodes[place]) ? nodes[place] : [""];
  const isTitle =
    tag === "h3" &&
    inside?.join("").trim().toLowerCase() === name.toLowerCase();
  return isTitle ? nodes.slice(place + 1) : nodes;
};

const _startOf = async ({ body }: Response): Promise<string> => {
  const decoder = new TextDecoder();
  let text = "";
  for await (const part of body ?? []) {
    text += decoder.decode(part, { stream: true });
    if (text.length >= LONGEST) break;
  }
  return text.slice(0, LONGEST);
};

const _download = async (url: string, ctx): Promise<string> => {
  const response = await ctx.fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (!response.ok) throw new Error(`a README answered ${response.status}`);
  return _startOf(response);
};

export const readmeOf = async (item: Item, ctx): Promise<Node[] | null> => {
  const url = URL.parse(item.readme);
  if (url?.protocol !== "https:" || !HOSTS.includes(url.host)) return null;
  const cache = ctx.useCache("readmes", DAY);
  try {
    const kept = await cache.get(item.readme);
    const text = kept ?? (await _download(item.readme, ctx));
    if (kept === undefined || kept === null) await cache.set(item.readme, text);
    return _withoutTitle(await _tree(Bun.markdown.html(text), item, ctx), item);
  } catch (err) {
    console.warn(`[community-store] ${err.message}`);
    return null;
  }
};
