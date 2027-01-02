export const COMMAND = "!community";

export const KIND_WORDS = {
  plugin: "plugins",
  theme: "themes",
  engine: "engines",
  transport: "transports",
  autocomplete: "autocomplete",
  favicon: "favicons",
  shortcut: "shortcuts",
};

export const SORTS = ["", "added", "updated", "name"];

const MARKS = { type: "type:", store: "store:", sort: "sort:" };

export const NOTHING = {
  kind: "",
  type: "",
  stores: [],
  sort: "",
  words: "",
};

export const slugOf = (text) => text.toLowerCase().replace(/\s+/g, "-");

const _kindOf = (word) =>
  Object.keys(KIND_WORDS).find(
    (kind) => kind === word || KIND_WORDS[kind] === word,
  );

export const sameType = (a, b) => slugOf(a) === slugOf(b);

export const readAsked = (args) => {
  const asked = { ...NOTHING };
  const stores = [];
  const words = [];
  args
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .forEach((word, place) => {
      const small = word.toLowerCase();
      const mark = Object.keys(MARKS).find((key) =>
        small.startsWith(MARKS[key]),
      );
      const kind = place === 0 && _kindOf(small);
      if (kind) asked.kind = kind;
      else if (mark === "store") stores.push(small.slice(MARKS.store.length));
      else if (mark) asked[mark] = small.slice(MARKS[mark].length);
      else words.push(word);
    });
  if (!SORTS.includes(asked.sort)) asked.sort = NOTHING.sort;
  return { ...asked, stores, words: words.join(" ") };
};

export const writeAsked = ({ kind, type, stores, sort, words }) =>
  [
    KIND_WORDS[kind],
    type && `${MARKS.type}${slugOf(type)}`,
    ...stores.map((store) => `${MARKS.store}${store}`),
    sort && `${MARKS.sort}${sort}`,
    words,
  ]
    .filter(Boolean)
    .join(" ");

export const searchFor = (text) =>
  `?q=${encodeURIComponent(`${COMMAND} ${text}`.trim())}`;

export const isFront = (asked) => writeAsked(asked) === "";

export const isGrouped = ({ kind, sort }) => !kind && !sort;
