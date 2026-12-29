const PHONE = "(max-width: 767px), (max-height: 499px) and (pointer: coarse)";

const column = document.querySelector("#results-page > .spine");
const sheet = column?.querySelector(".spine-sheet");
const layout = document.getElementById("results-layout");
const phone = window.matchMedia(PHONE);

function seatPanels() {
  const preview = document.getElementById("media-preview-panel");
  const filters = document.getElementById("image-filters-bar");
  const host = phone.matches ? column : sheet;
  if (preview && preview.parentElement !== layout) document.getElementById("results-main").after(preview);
  if (filters && filters.parentElement !== host) host.append(filters);
}

if (sheet && layout && !window.degoog?.ui) {
  const moves = new MutationObserver(seatPanels);
  [sheet, layout].forEach((host) => moves.observe(host, { childList: true }));
  phone.addEventListener("change", seatPanels);
  seatPanels();
}
