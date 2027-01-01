export default function () {
  document.addEventListener(
    "error",
    (event) => {
      if (event.target.matches?.(".tm-result img")) event.target.hidden = true;
    },
    true,
  );

  document.addEventListener("click", (event) => {
    const picked = event.target.closest?.("[data-tm-tab]");
    const tabs = picked?.closest(".tm-tabs");
    if (!tabs) return;
    for (const tab of tabs.querySelectorAll("[data-tm-tab]")) tab.classList.toggle("active", tab === picked);
    for (const panel of tabs.querySelectorAll("[data-tm-panel]")) panel.hidden = panel.dataset.tmPanel !== picked.dataset.tmTab;
  });
}
