const { ui } = window.degoog;

ui.fitPlaceholder("#search-input, #results-search-input", {
  shorter: [document.querySelector("[data-refine]")?.dataset.refine ?? ""],
  when: (input) => !!input.closest(".degoog-search-image-attached"),
});

ui.each(".degoog-search-bar .degoog-search-image-toast", (toast) => {
  const input = toast.closest(".degoog-search-bar").querySelector("#results-search-input, #search-input");
  if (!input) return;
  if (ui.isPhone() && input.id === "results-search-input") {
    toast.dataset.place = "above";
    return;
  }
  const fits = ui.textFits(input, toast.textContent);
  toast.dataset.place = fits ? "in" : "below";
  if (!fits) return;
  const style = getComputedStyle(input);
  const [top, left, right, bottom] = ["Top", "Left", "Right", "Bottom"].map((side) => parseFloat(style["padding" + side]));
  toast.style.left = input.offsetLeft + left + "px";
  toast.style.width = input.clientWidth - left - right + "px";
  toast.style.top = input.offsetTop + top + (input.clientHeight - top - bottom - toast.offsetHeight) / 2 + "px";
});

function fitCrop(dialog) {
  const panel = dialog.querySelector(".degoog-search-image-crop-panel");
  const image = dialog.querySelector(".degoog-search-image-crop-img");
  const fit = () => {
    if (!dialog.open || !image.offsetHeight) return;
    const chrome = panel.scrollHeight - image.offsetHeight;
    image.style.maxHeight = `min(${parseFloat(getComputedStyle(panel).maxHeight) - chrome}px, 58vh, 32rem)`;
  };
  const sizes = new ResizeObserver(fit);
  sizes.observe(image);
  window.addEventListener("resize", fit);
  dialog.addEventListener("close", () => {
    sizes.disconnect();
    window.removeEventListener("resize", fit);
  });
}

ui.each(".degoog-search-image-crop", fitCrop);
