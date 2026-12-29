const list = document.getElementById("results-list");
const asked = () => document.getElementById("results-search-input")?.value.trim() ?? "";

const ADDRESS =
  /^(?:[a-z][a-z\d+.-]*:\/\/)?(?:localhost|\[[\da-f:.]+\]|(?:\d{1,3}\.){3}\d{1,3}|[^\s\/›,:?#]+\.[^\s\/›,:?#.]*\p{L}[^\s\/›,:?#.]*|\p{L}[\p{L}\p{N}_-]*(?=(?::\d+)?\/))(?::\d+)?(?=$|\s*[\/›?#])/iu;

const strong = (words) => {
  const node = document.createElement("b");
  node.textContent = words;
  return node;
};

window.degoog.ui.each("#results-list .result-cite", (cite) => {
  const address = !cite.children.length && ADDRESS.exec(cite.textContent)?.[0];
  if (address) cite.replaceChildren(strong(address), cite.textContent.slice(address.length));
});

window.degoog.ui.each("#results-sidebar .related-search-link", (link) => {
  const known = new Set(asked().toLocaleLowerCase().split(/\s+/));
  link.replaceChildren(
    ...link.textContent
      .trim()
      .split(/(\s+)/)
      .map((word) => (!word.trim() || known.has(word.toLocaleLowerCase()) ? word : strong(word))),
  );
});

window.addEventListener("degoog-list-changed", () => list.toggleAttribute("data-plugin", asked().startsWith("!")));

document.addEventListener("focusin", ({ target }) => {
  if (target.matches(".imdb-cast-card:focus-visible")) window.degoog.ui.reveal(target, { align: "center" });
  if (target.matches(".home-feed-card:focus-visible")) window.degoog.ui.reveal(target);
});
