const FLAGS = {
  naturalLanguage: false,
  openSnap: false,
  openBase: false,
  encodeQuery: true,
  spaceToPlus: true,
};
const TEXTS = [
  "name",
  "shortcut",
  "url",
  "snapDomain",
  "regex",
  "naturalLanguagePhrases",
];

const _textOf = (value) => (typeof value === "string" ? value.trim() : "");

const _listOf = (saved) => {
  try {
    const list = JSON.parse(saved || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const _bangOf = (row) => ({
  ...Object.fromEntries(TEXTS.map((key) => [key, _textOf(row?.[key])])),
  ...Object.fromEntries(
    Object.entries(FLAGS).map(([key, usual]) => [
      key,
      String(row?.[key] ?? usual) === "true",
    ]),
  ),
});

export const bangsOf = ({ settings }) =>
  _listOf(settings.bangs)
    .map(_bangOf)
    .filter(({ shortcut, url }) => shortcut && url);
