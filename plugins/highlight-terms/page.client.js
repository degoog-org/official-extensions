const TEXTS = ".result-title, .result-snippet";
const MARK = "data-highlighted";
const SPECIAL = /[.*+?^${}()|[\]\\]/g;
const LETTER = "[\\p{L}\\p{M}\\p{N}_]";
const HAS_LETTER = new RegExp(LETTER, "u");

const _highlighted = new WeakMap();

const _patternOf = (query) => {
  const words = query
    .split(/\s+/)
    .filter((word) => word.length > 1 && HAS_LETTER.test(word));
  if (!words.length) return null;
  const either = words.map((word) => word.replace(SPECIAL, "\\$&")).join("|");
  return new RegExp(`(?<!${LETTER})(?:${either})(?!${LETTER})`, "giu");
};

const _textsIn = (element) => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
};

const _strong = (word) => {
  const strong = document.createElement("strong");
  strong.setAttribute(MARK, "");
  strong.textContent = word;
  return strong;
};

const _wrapWords = (node, pattern) => {
  const text = node.nodeValue;
  const parts = [];
  let end = 0;
  for (const { 0: word, index } of text.matchAll(pattern)) {
    parts.push(text.slice(end, index), _strong(word));
    end = index + word.length;
  }
  if (parts.length)
    node.replaceWith(...[...parts, text.slice(end)].filter(Boolean));
};

const _unwrap = (element) => {
  element
    .querySelectorAll(`[${MARK}]`)
    .forEach((strong) => strong.replaceWith(...strong.childNodes));
  element.normalize();
};

const _highlight = (element, pattern) => {
  const done = `${pattern.source}\n${element.textContent}`;
  if (_highlighted.get(element) === done) return;
  _highlighted.set(element, done);
  _unwrap(element);
  for (const node of _textsIn(element)) _wrapWords(node, pattern);
};

export default ({ onSearch }) => {
  const list = document.getElementById("results-list");
  if (!list) return;
  let searched = "";

  const highlightAll = () => {
    const pattern = _patternOf(
      new URLSearchParams(location.search).get("q") ?? searched,
    );
    if (pattern)
      document
        .querySelectorAll(TEXTS)
        .forEach((element) => _highlight(element, pattern));
  };

  onSearch(({ query }) => {
    searched = query;
  });
  new MutationObserver(highlightAll).observe(list, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  highlightAll();
};
