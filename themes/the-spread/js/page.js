const { ui } = window.degoog;
const label = window.scopedT("themes/The Spread");
const home = document.getElementById("main-home");
const strip = document.getElementById("results-tabs");
const COLUMN_MENUS = ".tools-field-menu, .degoog-img-filter-options";

ui.packGrid(".dyn-grid");
ui.fadeEdges(".glance-ai-rail, .weather-hourly-scroll, .tools-lang-list");
ui.fadeEdges("#results-main :is(.tmdb-tab-bar, .imdb-cast-scroll)", { size: 48, follow: ".tmdb-tab-btn--active" });
ui.fadeEdges(".dyn-card-body, .dyn-pick-list", { size: 32 });
ui.fadeEdges("#results-page #image-filters-bar, .degoog-img-sidebar-body");
ui.fadeEdges(".home-news-feed, .ac-dropdown, .tools-field-menu", { mask: false });
ui.fadeEdges("#results-tabs", { mask: false, follow: ".results-tab.active" });
ui.keepOnScreen(".ac-dropdown, #results-tabs + #tools-panel .tools-field-menu");
ui.fitPlaceholder("#search-input, #results-search-input", {
  shorter: [label("spread.refine")],
  when: (input) => !!input.closest(".degoog-search-image-attached"),
});

ui.each(".degoog-search-image-toast", (note) => {
  const field = note.parentElement?.querySelector("input.search-input, input[type='text'], input[type='search']");
  if (!field) return;
  if (!ui.textFits(field, note.textContent)) return note.classList.add("spread-below");
  note.style.left = `${field.offsetLeft}px`;
  note.style.width = `${field.offsetWidth}px`;
});

ui.each(".wiki-footer-link", (link) => {
  const words = link.textContent.trim();
  if (!words.endsWith("\u2197")) return;
  link.textContent = words.slice(0, -1).trim();
  link.classList.add("spread-out");
});

ui.each("#main-home #search-input", (field) => {
  field.placeholder ||= label("spread.search-web");
});

const findFeed = () =>
  home.querySelector(".home-news-feed:not(:empty)") ??
  [...home.querySelectorAll("[data-ext] .degoog-strip")].find(
    (row) => row.offsetHeight,
  );

const addFeedJump = () => {
  const placed = home.querySelector(".spread-to-feed");
  const feed = findFeed();
  if (!feed) return placed?.remove();
  if (placed) return;
  const jump = document.createElement("button");
  jump.type = "button";
  jump.className = "spread-to-feed";
  jump.dataset.themePart = "";
  jump.textContent = label("spread.your-feeds");
  jump.addEventListener("click", () =>
    findFeed()?.scrollIntoView({ behavior: "smooth" }),
  );
  document.getElementById("home-search")?.after(jump);
};

if (home) {
  window.addEventListener("degoog-home-changed", addFeedJump);
  addFeedJump();
}

const holdColumn = () => {
  const side = document.getElementById("image-filters-bar");
  if (!side) return;
  const open = [...side.querySelectorAll(COLUMN_MENUS)].some((menu) => menu.offsetHeight);
  const held = open && getComputedStyle(side).position === "sticky";
  side.classList.toggle("spread-held", held);
  if (held) side.style.setProperty("--spread-room", `${Math.max(112, innerHeight - 12 - side.getBoundingClientRect().top)}px`);
};

const shown = new ResizeObserver((entries) => {
  holdColumn();
  for (const { target } of entries) {
    if (!target.offsetHeight) continue;
    const menu = target.closest(COLUMN_MENUS);
    ui.reveal(menu === target ? menu.parentElement : menu.querySelector(".tools-date-apply"), { gap: menu === target ? 24 : 12 });
  }
});

ui.each(`:is(#image-filters-bar, .degoog-img-sidebar-body) :is(${COLUMN_MENUS}), .tools-custom-date`, (menu) => shown.observe(menu));
window.addEventListener("scroll", holdColumn, { passive: true });
window.addEventListener("resize", holdColumn);

if (strip) {
  window.addEventListener("degoog-tabs-changed", () => {
    const query = history.state?.query || new URLSearchParams(location.search).get("q") || "";
    const offered = [...strip.querySelectorAll(".results-tab")].some((tab) => tab.style.display !== "none");
    strip.classList.toggle("spread-bare", query.startsWith("!") && !offered);
  });
  strip.addEventListener("wheel", (event) => {
    if (strip.scrollWidth <= strip.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const before = strip.scrollLeft;
    strip.scrollLeft += getComputedStyle(strip).direction === "rtl" ? -event.deltaY : event.deltaY;
    if (strip.scrollLeft !== before) event.preventDefault();
  }, { passive: false });
}
