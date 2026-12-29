const reveal = (node) => node.scrollIntoView({ block: "nearest", inline: "nearest" });

const low = matchMedia("(max-height: 499px)");
const wide = matchMedia("(min-width: 768px)");

const show = (group, toggle) => {
  if (low.matches) {
    const column = group.closest(wide.matches ? "#image-filters-bar" : ".degoog-img-sidebar-body");
    column.scrollTop += group.getBoundingClientRect().top - column.getBoundingClientRect().top;
    if (wide.matches) reveal(column);
    return;
  }
  [group, toggle].forEach(reveal);
};

const showDates = (menu) => {
  const first = menu.querySelector(".tools-custom-date input");
  if (!first) return;
  if (menu.closest("#image-filters-bar")) {
    reveal(menu.querySelector(".tools-date-apply"));
    return;
  }
  const end = menu.scrollHeight - menu.clientHeight;
  menu.scrollTo({ top: Math.min(end, first.offsetTop - 4) });
};

document.addEventListener("click", ({ target }) => {
  const custom = target.closest?.('.tools-option[data-time="custom"]');
  if (custom) {
    requestAnimationFrame(() => showDates(custom.closest(".tools-field-menu")));
    return;
  }
  const toggle = target.closest?.("#image-filters-bar :is(.tools-field-toggle, .degoog-accordion-toggle)");
  const group = toggle?.closest(".tools-field, .degoog-img-filter-group");
  if (!group) return;
  requestAnimationFrame(() => {
    if (group.querySelector(".tools-field-menu, .degoog-accordion-body")?.offsetHeight) show(group, toggle);
  });
});

const lean = (input) =>
  input.toggleAttribute(
    "data-latin",
    document.documentElement.dir === "rtl" &&
      input.scrollWidth > input.clientWidth &&
      !/^[^\p{L}]*[\u0590-\u08ff]/u.test(input.value),
  );

for (const input of document.querySelectorAll("#search-input, #results-search-input")) {
  new ResizeObserver(() => lean(input)).observe(input);
  input.addEventListener("blur", () => lean(input));
}

window.addEventListener("degoog-list-changed", () => {
  const field = document.getElementById("results-search-input");
  if (field) lean(field);
});
