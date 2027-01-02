const types = document.getElementById("home-search");

function chosenType() {
  const chosen = types.querySelector('.spine-type[aria-pressed="true"]');
  return chosen && chosen.dataset.type !== "web" ? chosen.dataset.type : null;
}

function addType(tab) {
  const group = types.querySelector(".spine-types");
  if (!group || group.querySelector('[data-type="tab:' + tab.id + '"]')) return;
  const button = document.createElement("button");
  const key = "search-templates.tabs." + tab.id.replace(/^engine:/, "");
  const label = window.scopedT("themes/degoog")(key);
  button.type = "button";
  button.className = "spine-type";
  button.dataset.type = "tab:" + tab.id;
  button.setAttribute("aria-pressed", "false");
  button.textContent = label === key ? tab.name : label;
  group.appendChild(button);
}

async function loadTypes() {
  try {
    const response = await fetch((window.__DEGOOG_BASE_URL__ ?? "") + "/api/search-tabs");
    if (!response.ok) return;
    const data = await response.json();
    (data.tabs ?? []).filter((tab) => tab.id.startsWith("engine:")).forEach(addType);
  } catch (error) {
    console.debug("[spine] search types unavailable", error);
  }
}

const main = document.getElementById("main-home");

function recentreDashboard() {
  new MutationObserver((_, observer) => {
    if (!main.querySelector(".dyn-root") || !main.querySelector(".spine-types")) return;
    observer.disconnect();
    document.fonts.ready.then(() => requestAnimationFrame(() => window.dispatchEvent(new Event("resize"))));
  }).observe(main, { childList: true, subtree: true });
}

function seatPanel() {
  const app = document.getElementById("app");
  const top = types.getBoundingClientRect().top - app.getBoundingClientRect().top;
  app.style.setProperty("--panel-top", top + "px");
  const links = document.getElementById("home-footer");
  if (links) app.style.setProperty("--panel-bottom", app.getBoundingClientRect().bottom - links.getBoundingClientRect().bottom + "px");
}

if (types && main) {
  recentreDashboard();
  const watcher = new ResizeObserver(seatPanel);
  const links = document.getElementById("home-footer");
  if (links) watcher.observe(links);
  watcher.observe(main);
  watcher.observe(types);
  const logo = document.getElementById("home-logo");
  if (logo) watcher.observe(logo);
  window.addEventListener("resize", () => requestAnimationFrame(seatPanel));
}

if (types) {
  types.addEventListener("click", (event) => {
    const picked = event.target.closest(".spine-type");
    if (!picked) return;
    types.querySelectorAll(".spine-type").forEach((button) => button.setAttribute("aria-pressed", String(button === picked)));
    types.querySelector("#search-input")?.focus();
  });

  document.addEventListener(
    "submit",
    (event) => {
      const type = chosenType();
      const query = types.querySelector("#search-input")?.value.trim();
      if (event.target.id !== "search-form-home" || !type || !query || !window.degoog?.search) return;
      event.preventDefault();
      event.stopPropagation();
      window.degoog.search(query, type);
    },
    true,
  );

  window.degoog.ui.each("#home-search .spine-types", loadTypes);
}

function markHidden() {
  requestAnimationFrame(() => {
    const input = document.getElementById("search-input");
    if (input) input.toggleAttribute("data-cut", input.scrollWidth - input.clientWidth - Math.abs(input.scrollLeft) > 1);
  });
}

["input", "keyup", "click", "focusout"].forEach((type) => document.addEventListener(type, markHidden));

const NEARLY = 48;
const narrow = window.matchMedia("(max-width: 767px)");
function fitHome() {
  main.style.removeProperty("--lift");
  const over = document.documentElement.scrollHeight - window.innerHeight;
  if (over > 0 && over <= NEARLY) main.style.setProperty("--lift", over + "px");
  seatPanel();
}

if (types && main) {
  window.addEventListener("degoog-home-changed", fitHome);
  new MutationObserver(fitHome).observe(document.documentElement, { attributeFilter: ["data-home-cards"] });
  new ResizeObserver(() => requestAnimationFrame(fitHome)).observe(main);
  fitHome();
  const liftPanel = ({ target }) => {
    if (target.id !== "search-input" || !narrow.matches) return;
    document.getElementById("app").setAttribute("data-used", "");
    seatPanel();
  };
  types.addEventListener("click", liftPanel);
  types.addEventListener("input", liftPanel);
  window.addEventListener("resize", () => requestAnimationFrame(fitHome));
}
