const CLAMPED =
  ".home-feed-card-title, .tmdb-bio, .spine-names, .result-engines, .gh-slot-desc, .glance-ai-rail-title, #results-list[data-plugin] .result-item:not([data-result-url]) .result-snippet, .tmdb-season-overview";

function markCut(entries) {
  entries.forEach(({ target }) => {
    if (target.clientHeight) target.toggleAttribute("data-cut", target.scrollHeight > target.clientHeight + 1);
  });
}

function isolateNames(line) {
  const [node] = line.childNodes;
  if (line.childNodes.length !== 1 || node.nodeType !== Node.TEXT_NODE) return;
  const at = node.data.indexOf(": ");
  if (at < 0) return;
  const names = document.createElement("bdi");
  names.className = "spine-names";
  names.textContent = node.data.slice(at + 2);
  node.data = node.data.slice(0, at + 1);
  line.append(names);
}

if (document.documentElement.dir === "rtl") {
  const sizes = new ResizeObserver(markCut);
  window.degoog.ui.each(CLAMPED, (text) => sizes.observe(text));
  window.degoog.ui.each(".glance-sources", isolateNames);
}
