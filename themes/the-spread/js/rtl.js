const { ui } = window.degoog;
const CUT = ".result-title, .result-snippet, .result-cite, .home-feed-card-title, .glance-ai-rail-title, .gh-slot-desc";
const RTL_LETTER = /[\u0590-\u08ff\ufb1d-\ufefc]/;

const aimField = () => {
  const field = document.getElementById("results-search-input");
  if (!field) return;
  field.dir = "auto";
  field.classList.toggle("spread-long", field.scrollWidth > field.clientWidth + 1);
};

const aim = (text) => {
  const letter = (text.querySelector("bdi") ?? text).textContent.match(/\p{L}/u)?.[0];
  if (!letter) return;
  text.dir = RTL_LETTER.test(letter) ? "rtl" : "ltr";
  text.classList.remove("spread-cut");
  const style = getComputedStyle(text);
  const lines = parseInt(style.webkitLineClamp, 10);
  const half = parseFloat(style.lineHeight) / 2 || 12;
  if (text.dir !== "ltr" || !lines || text.scrollHeight - text.clientHeight <= half) return;
  text.style.setProperty("--spread-lines", lines);
  text.classList.add("spread-cut");
};

const isolateNames = (line) => {
  const cut = line.textContent.indexOf(": ");
  if (line.firstElementChild || cut < 0) return;
  const names = line.textContent.slice(cut + 2).split(", ").flatMap((name, index) => {
    const one = document.createElement("bdi");
    one.textContent = name;
    return index ? [", ", one] : [one];
  });
  line.replaceChildren(line.textContent.slice(0, cut + 2), ...names);
};

if (document.documentElement.dir === "rtl") {
  const sizes = new ResizeObserver((entries) => entries.forEach(({ target }) => aim(target)));
  ui.each(CUT, (text) => sizes.observe(text));
  ui.each("#results-main .glance-box .glance-sources", isolateNames);
  ui.each("#results-search-input", (field) => {
    new ResizeObserver(aimField).observe(field);
    field.addEventListener("focusout", aimField);
  });
  window.addEventListener("degoog-list-changed", aimField);
  document.fonts.ready.then(() => document.querySelectorAll(CUT).forEach(aim));
}
