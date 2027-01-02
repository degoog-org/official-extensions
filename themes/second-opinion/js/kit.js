const { ui } = window.degoog;

const actionBar = document.getElementById("results-search-bar");
const floor = () =>
  actionBar && getComputedStyle(actionBar).position === "fixed" ? actionBar.getBoundingClientRect().top : innerHeight;

ui.packGrid(".dyn-grid");
ui.fadeEdges("#results-tabs", { mask: false, follow: ".results-tab.active" });
ui.fadeEdges("#image-filters-bar, .degoog-img-sidebar-body", { mask: false });
ui.keepOnScreen("#results-list .degoog-dropdown--actions-menu", { flip: true, floor });
ui.fitPlaceholder("#search-input, #results-search-input", {
  shorter: [document.querySelector("[data-refine]")?.dataset.refine ?? ""],
  when: (input) => !!input.closest(".degoog-search-image-attached"),
});

ui.each(".degoog-search-image-toast", (note) => {
  const input = note.closest(".degoog-search-bar")?.querySelector("#search-input, #results-search-input");
  if (!input || !matchMedia("(min-width: 768px)").matches || !ui.textFits(input, note.textContent, "::placeholder")) return;
  note.dataset.inside = "";
  const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = input;
  for (const [side, size] of Object.entries({ left, top, width, height })) note.style[side] = `${size}px`;
  input.addEventListener("input", () => note.remove(), { once: true });
});
