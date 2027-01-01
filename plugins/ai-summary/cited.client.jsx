import { pickSources } from "./rich.client.js";
import { SiteCard } from "./sites.client.jsx";

const GAP = 6;
const EDGE = 8;

export const Cited = ({ sources }, { state, t }) => {
  const picked = pickSources(sources, state.cited?.numbers ?? []);
  return (
    <div
      class={state.cited?.isPinned ? "ai-cited ai-cited--pinned" : "ai-cited"}
      popover="manual"
    >
      {picked.length > 1 ? <small>{t("sources")}</small> : null}
      {picked.map((source) => (
        <SiteCard source={source}>
          {source.snippet ? <small>{source.snippet}</small> : null}
        </SiteCard>
      ))}
    </div>
  );
};

function _place(box, chip) {
  const near = chip.getBoundingClientRect();
  const { width, height } = box.getBoundingClientRect();
  const isAbove = near.top - EDGE >= height;
  box.style.top = `${isAbove ? near.top - height - GAP : near.bottom + GAP}px`;
  box.style.left = `${Math.max(EDGE, Math.min(near.left, innerWidth - width - EDGE))}px`;
}

export function startCites({ el, signal, state }) {
  let chip = null;
  const box = () => el.querySelector(".ai-cited");
  const chipAt = (target) => target.closest?.(".ai-cite");

  function close() {
    chip?.classList.remove("ai-cite--open");
    chip = null;
    state.cited = null;
    box()?.hidePopover();
  }

  async function open(next, isPinned) {
    chip?.classList.remove("ai-cite--open");
    chip = next;
    chip.classList.toggle("ai-cite--open", isPinned);
    state.cited = {
      numbers: chip.dataset.cites.split(",").map(Number),
      isPinned,
    };
    await Promise.resolve();
    if (chip !== next) return;
    if (!box().matches(":popover-open")) box().showPopover();
    _place(box(), chip);
  }

  const isPinned = () => Boolean(state.cited?.isPinned);
  const onHover = (listener) => (event) => {
    if (!isPinned() && event.pointerType !== "touch") listener(event);
  };

  el.addEventListener(
    "pointerover",
    onHover(({ target }) => chipAt(target) && open(chipAt(target), false)),
    { signal },
  );
  el.addEventListener(
    "pointerout",
    onHover(({ target, relatedTarget }) => {
      if (chipAt(target) && !chipAt(target).contains(relatedTarget)) close();
    }),
    { signal },
  );
  document.addEventListener(
    "click",
    ({ target }) => {
      const pressed = el.contains(target) && chipAt(target);
      if (pressed && !(isPinned() && pressed === chip)) open(pressed, true);
      else if (isPinned() && !box()?.contains(target)) close();
    },
    { signal },
  );
  document.addEventListener(
    "keydown",
    ({ key }) => key === "Escape" && isPinned() && close(),
    { signal },
  );
  addEventListener(
    "scroll",
    () => chip && (isPinned() ? _place(box(), chip) : close()),
    { signal, passive: true },
  );
}
