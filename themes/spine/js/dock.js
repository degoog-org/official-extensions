const { ui } = window.degoog;
const dock = document.querySelector("#results-page > .spine");
const layout = window.matchMedia(window.__DEGOOG_REGIONS__.phoneQuery);
const root = document.documentElement.style;

const STRIPS = ".tmdb-tab-bar, .imdb-filmography-scroll, .glance-ai-rail, .weather-hourly-scroll, .imdb-cast-scroll";
const CARDS = ":is(#main-home, #results-page) :is(.dyn-card-body, .dyn-pick-list)";
const CHIPS = ".tools-field-toggle, .sidebar-accordion-toggle, .degoog-accordion-toggle";

ui.trackKeyboard();
ui.fadeEdges(`${STRIPS}, ${CARDS}`, { follow: ".tmdb-tab-btn--active" });
ui.fadeEdges(".home-news-feed", { size: 48 });
ui.fadeEdges("#home-search .spine-types", { follow: '.spine-type[aria-pressed="true"]' });
ui.fadeEdges("#results-tabs", { follow: ".results-tab.active" });
ui.fadeEdges(".spine-sheet, .spine .tools-lang-list");
ui.fadeEdges(".degoog-img-filter-options", { mask: false });
ui.keepOnScreen(".ac-dropdown", { min: 44 });
ui.packGrid("#main-home .dyn-grid");
ui.each(":is(#sidebar-col, #image-filters-bar) .sidebar-accordion", (panel) => {
  panel.classList.toggle("open", !ui.isPhone());
  panel.querySelector(".sidebar-accordion-toggle")?.setAttribute("aria-expanded", String(!ui.isPhone()));
});

function setFiltering(open) {
  dock.classList.toggle("filtering", open);
  dock.querySelector(".spine-more")?.setAttribute("aria-expanded", String(open));
}

function fadeChips() {
  const strip = document.getElementById("image-filters-bar");
  if (!strip || !ui.isPhone()) return;
  const chips = [...strip.querySelectorAll(CHIPS)];
  const box = strip.getBoundingClientRect();
  const spots = chips.map((chip) => chip.getBoundingClientRect());
  chips.forEach((chip, index) => {
    const spot = spots[index];
    const edges = {
      "--chip-from": spot.left < box.left - 1 && box.left - spot.left,
      "--chip-to": spot.right > box.right + 1 && box.right - spot.left,
    };
    Object.entries(edges).forEach(([name, at]) => {
      if (at === false) chip.style.removeProperty(name);
      else if (chip.style.getPropertyValue(name) !== at + "px") chip.style.setProperty(name, at + "px");
    });
  });
}

function keepFocus(event) {
  if (ui.isPhone() && event.target.closest(".spine-bar-row, .results-logo")) event.preventDefault();
}

function leaveField() {
  if (ui.isPhone()) requestAnimationFrame(() => document.getElementById("results-search-input")?.blur());
}

if (dock) {
  new ResizeObserver(() => root.setProperty("--spine-h", dock.offsetHeight + "px")).observe(dock);
  dock.addEventListener("mousedown", keepFocus);
  dock.addEventListener("click", (event) => {
    if (event.target.closest(".spine-more")) setFiltering(!dock.classList.contains("filtering"));
    else if (event.target.closest("#results-search-btn")) leaveField();
    const chip = event.target.closest(CHIPS);
    const strip = chip?.closest("#image-filters-bar");
    if (strip && ui.isPhone()) requestAnimationFrame(() => ui.reveal(chip, { scroller: strip }));
  });
  dock.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.id === "results-search-input") leaveField();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !dock.classList.contains("filtering")) return;
    setFiltering(false);
    dock.querySelector(".spine-more")?.focus();
  });
  layout.addEventListener("change", () => setFiltering(false));
  window.addEventListener("degoog-filters-changed", fadeChips);
  window.addEventListener("resize", fadeChips);
  dock.addEventListener("scroll", ({ target }) => target.id === "image-filters-bar" && fadeChips(), true);
}
