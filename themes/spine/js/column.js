const column = document.querySelector("#results-page > .spine");
const queryField = () => document.getElementById("results-search-input");

const FIT_MAX = 1.75;
const FIT_MIN = 1.125;
const FIT_STEP = 0.125;

function fitQuery() {
  const input = queryField();
  if (!input?.clientWidth) return;
  for (let size = FIT_MAX; size >= FIT_MIN; size -= FIT_STEP) {
    input.style.setProperty("--spine-fit", size + "rem");
    if (input.scrollWidth <= input.clientWidth) break;
  }
  input.toggleAttribute("data-cut", input.scrollWidth > input.clientWidth);
}

const MENU_ROOM = 12;
const EDGE_FADE = 24;
const AFTER_FOCUS = 80;

const shown = (part) => (part?.getBoundingClientRect().height ? part : null);

function seatMenu(field) {
  const menu = shown(field.querySelector(".tools-field-menu, .degoog-accordion-body"));
  const apply = shown(field.querySelector(".tools-date-apply"));
  if (!menu) return;
  if (window.degoog.ui.isPhone()) return (apply ?? menu).scrollIntoView({ block: "nearest" });
  const sheet = field.closest(".spine-sheet");
  if (!sheet) return;
  const floor = sheet.getBoundingClientRect().bottom - MENU_ROOM;
  if (apply) sheet.scrollTop += Math.max(0, apply.getBoundingClientRect().bottom - floor);
  else {
    const offset = field.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
    const faded = offset < EDGE_FADE && sheet.scrollTop > 0;
    if (faded || menu.getBoundingClientRect().bottom > floor) sheet.scrollTop += offset - EDGE_FADE;
  }
}

function revealMenu({ target }) {
  const field = target.closest(".tools-field, #image-filters-bar .degoog-accordion");
  if (!field || !target.closest(".tools-field-toggle, .tools-option, .degoog-accordion-toggle")) return;
  requestAnimationFrame(() => seatMenu(field));
  setTimeout(() => seatMenu(field), AFTER_FOCUS);
}

function namePicked() {
  for (const head of column.querySelectorAll(".degoog-img-filter-head")) {
    const picked = head.parentElement.querySelector(".degoog-img-filter-option.is-active .degoog-img-filter-text");
    if (picked) head.dataset.picked = picked.textContent;
  }
}

const MENUS = '.tools-field-toggle[aria-expanded="true"], .spine #image-filters-bar .degoog-accordion-toggle:not(.sidebar-accordion-toggle)[aria-expanded="true"]';
const openFields = () => [...document.querySelectorAll(MENUS)];

function closeOnOutsideClick({ target }) {
  if (!target.isConnected) return;
  openFields()
    .filter((toggle) => !toggle.closest(".tools-field, .degoog-accordion, .sidebar-accordion")?.contains(target))
    .forEach((toggle) => toggle.click());
}

function closeOnEscape(event) {
  if (event.key !== "Escape") return;
  const [toggle] = openFields();
  if (!toggle) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  toggle.click();
  toggle.focus();
}

if (column) {
  column.addEventListener("input", fitQuery);
  column.addEventListener("focusin", fitQuery);
  column.addEventListener("click", revealMenu);
  document.addEventListener("click", closeOnOutsideClick);
  document.addEventListener("keydown", closeOnEscape, true);
  window.addEventListener("degoog-filters-changed", namePicked);
  window.addEventListener("degoog-tabs-changed", fitQuery);
  window.addEventListener("degoog-list-changed", fitQuery);
  new ResizeObserver(fitQuery).observe(queryField());
  document.fonts.ready.then(() => requestAnimationFrame(fitQuery));
}
