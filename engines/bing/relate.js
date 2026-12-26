const TOP_RESULTS = 5;
const NEEDED_SHARE = 0.5;
const SAME_WORD_SHARE = 0.75;
const MAX_QUERY_LETTERS = 40;

const _segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

export const normalize = (text) =>
  (text || "")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const _words = (text) => [
  ...new Set(
    [..._segmenter.segment(normalize(text))]
      .filter((part) => part.isWordLike)
      .map((part) => part.segment),
  ),
];

const _withoutOperators = (query) => query.replace(/(^|\s)(-\S+|\p{L}+:\S+)/gu, " ");

const _sharedStart = (a, b) => {
  let length = 0;
  while (length < a.length && a[length] === b[length]) length++;
  return length;
};

const _credit = (word, seen) => {
  const shared = Math.max(0, ...seen.map((other) => _sharedStart(word, other)));
  return shared >= word.length * SAME_WORD_SHARE ? shared : 0;
};

const _textOf = ({ title, snippet, url }) => `${title} ${snippet || ""} ${url}`;

export const isRelated = (results, query) => {
  const wanted = _words(_withoutOperators(query));
  const letters = wanted.reduce((sum, word) => sum + word.length, 0);
  if (letters === 0 || results.length === 0) return true;
  const needed = Math.min(letters, MAX_QUERY_LETTERS) * NEEDED_SHARE;
  return results.slice(0, TOP_RESULTS).some((result) => {
    const seen = _words(_textOf(result));
    return wanted.reduce((sum, word) => sum + _credit(word, seen), 0) >= needed;
  });
};
