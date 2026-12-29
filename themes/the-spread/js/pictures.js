const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const fly = async (from, to, src, duration) => {
  const ghost = document.createElement("img");
  ghost.className = "spread-ghost";
  ghost.alt = "";
  ghost.src = src;
  document.body.append(ghost);
  const box = ({ left, top, width, height }) => ({
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
  const run = ghost.animate([box(from), box(to)], {
    duration,
    easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    fill: "forwards",
  });
  await run.finished.catch(() => {});
  ghost.remove();
};

const growPreview = async (thumb, from) => {
  const img = document.getElementById("media-preview-img");
  if (!img) return;
  img.style.visibility = "hidden";
  await Promise.race([img.decode().catch(() => {}), new Promise((done) => setTimeout(done, 400))]);
  const to = img.getBoundingClientRect();
  if (!to.width) {
    img.style.visibility = "";
    return;
  }
  await fly(from, to, thumb.currentSrc, 280);
  img.style.visibility = "";
};

const shrinkPreview = () => {
  const panel = document.getElementById("media-preview-panel");
  const img = document.getElementById("media-preview-img");
  const card = document.querySelector("#results-list .image-card.selected");
  if (!panel?.classList.contains("open") || !img?.currentSrc || !card || calm()) return;
  const from = img.getBoundingClientRect();
  const src = img.currentSrc;
  if (!from.width) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (panel.classList.contains("open")) return;
      fly(from, card.getBoundingClientRect(), src, 150);
    }),
  );
};

document.addEventListener(
  "click",
  (event) => {
    if (event.target.closest?.(".media-preview-close, #results-list .image-card.selected")) shrinkPreview();
  },
  true,
);
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Escape") shrinkPreview();
  },
  true,
);
document.addEventListener(
  "click",
  (event) => {
    const thumb = event.target.closest?.("#results-list .image-card")?.querySelector("img");
    const open = document.getElementById("media-preview-panel")?.classList.contains("open");
    if (!thumb || open || calm()) return;
    const from = thumb.getBoundingClientRect();
    setTimeout(() => growPreview(thumb, from), 0);
  },
  true,
);

const cards = () => [...document.querySelectorAll("#results-list .image-card")];

const roveTo = (card) => {
  for (const other of cards()) other.tabIndex = other === card ? 0 : -1;
};

window.addEventListener("degoog-list-changed", () => {
  const all = cards();
  if (all.filter((card) => card.tabIndex === 0).length === 1) return;
  roveTo(all.find((card) => card.dataset.idx === "0") ?? all[0]);
});

const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const neighbour = (card, [dx, dy]) => {
  const from = card.getBoundingClientRect();
  let best = null;
  let bestScore = Infinity;
  for (const other of cards()) {
    const to = other.getBoundingClientRect();
    if (other === card || !to.width) continue;
    const along = (to.x - from.x) * dx + (to.y - from.y) * dy;
    const across = Math.abs((to.x - from.x) * dy) + Math.abs((to.y - from.y) * dx);
    if (along <= 1 || across >= from.width / 2) continue;
    if (along < bestScore) {
      best = other;
      bestScore = along;
    }
  }
  return best;
};

let openedFrom = null;

document.addEventListener("click", ({ target }) => {
  const card = target.closest("#results-list .image-card");
  if (card) {
    openedFrom = card.dataset.idx;
    roveTo(card);
  } else if (target.closest("#media-preview-close")) returnToCard();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") return returnToCard();
  const card = event.target.closest?.("#results-list .image-card");
  const step = STEPS[event.key];
  if (!card || !step || event.altKey || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  event.stopPropagation();
  const next = neighbour(card, step);
  if (!next) return;
  roveTo(next);
  next.focus();
}, true);

function returnToCard() {
  if (openedFrom === null) return;
  const card = cards().find((one) => one.dataset.idx === openedFrom);
  openedFrom = null;
  requestAnimationFrame(() => card?.focus());
}
