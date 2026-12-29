const say = window.scopedT ? window.scopedT("themes/Second Opinion") : (key) => key;
const results = document.getElementById("results-list");

if (results && "popover" in HTMLElement.prototype) {
  const box = document.createElement("ul");
  box.id = "so-names";
  box.className = "so-names";
  box.popover = "manual";
  box.tabIndex = -1;
  box.setAttribute("aria-label", say("engines.found"));

  let owner = null;
  let pinned = false;
  let timer = 0;

  const close = () => {
    clearTimeout(timer);
    owner?.setAttribute("aria-expanded", "false");
    owner = null;
    pinned = false;
    if (box.isConnected && box.matches(":popover-open")) box.hidePopover();
  };

  const place = () => {
    const at = owner.getBoundingClientRect();
    const size = box.getBoundingClientRect();
    const gap = 6;
    const edge = 12;
    const above = at.bottom + gap + size.height > innerHeight - edge && at.top > size.height + gap + edge;
    const rtl = getComputedStyle(owner).direction === "rtl";
    const start = rtl ? at.right - size.width : at.left;
    box.style.top = `${above ? at.top - gap - size.height : at.bottom + gap}px`;
    box.style.left = `${Math.max(edge, Math.min(start, innerWidth - size.width - edge))}px`;
  };

  const open = (trigger, pin) => {
    clearTimeout(timer);
    if (owner === trigger) {
      pinned ||= pin;
      return;
    }
    close();
    owner = trigger;
    pinned = pin;
    box.replaceChildren(
      ...JSON.parse(trigger.dataset.names).map((name) => {
        const line = document.createElement("li");
        line.textContent = name;
        return line;
      }),
    );
    trigger.after(box);
    trigger.setAttribute("aria-expanded", "true");
    box.showPopover();
    box.scrollTop = 0;
    place();
  };

  const soon = (action, wait) => {
    clearTimeout(timer);
    timer = setTimeout(action, wait);
  };

  const triggerOf = (target) => target.closest?.("[data-names]");

  results.addEventListener("click", (event) => {
    const trigger = triggerOf(event.target);
    if (!trigger) return;
    if (owner === trigger && pinned) close();
    else open(trigger, true);
  });

  results.addEventListener("keydown", (event) => {
    const trigger = triggerOf(event.target);
    if (!trigger || trigger.localName === "button" || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    trigger.click();
  });

  results.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    const trigger = triggerOf(event.target);
    if (trigger) soon(() => trigger.isConnected && open(trigger, false), 120);
    else if (box.contains(event.target)) clearTimeout(timer);
    else if (owner && !pinned) soon(close, 180);
  });

  results.addEventListener("pointerleave", () => {
    if (!pinned) soon(close, 180);
  });

  results.addEventListener("focusin", (event) => {
    const trigger = triggerOf(event.target);
    if (trigger?.matches(":focus-visible")) open(trigger, false);
  });

  results.addEventListener("focusout", (event) => {
    if (!owner || box.contains(event.relatedTarget) || event.relatedTarget === owner) return;
    if (!pinned || event.relatedTarget) close();
  });

  document.addEventListener("pointerdown", (event) => {
    if (owner && !box.contains(event.target) && triggerOf(event.target) !== owner) close();
  });

  document.addEventListener("keydown", (event) => {
    if (!owner || event.key !== "Escape") return;
    event.stopPropagation();
    close();
  }, true);

  document.addEventListener("scroll", (event) => {
    if (owner && event.target !== box) close();
  }, { capture: true, passive: true });

  addEventListener("resize", close);
  new MutationObserver(() => owner && !owner.isConnected && close()).observe(results, { childList: true, subtree: true });
}
