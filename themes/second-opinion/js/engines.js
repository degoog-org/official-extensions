const say = window.scopedT ? window.scopedT("themes/Second Opinion") : (key) => key;
const row = document.getElementById("so-engines");
const list = document.getElementById("results-list");
const without = document.getElementById("so-without");
const sides = ["results-sidebar", "image-filters-bar"].map((id) => document.getElementById(id)).filter(Boolean);

if (window.scopedT) {
  const word = window.scopedT("themes/degoog")("search-templates.sidebar.retry");
  document.documentElement.style.setProperty("--retry", JSON.stringify(word));
}

if (row && list && without) {
  const MANY = 8;
  const found = new WeakMap();
  const muted = new Set();
  const missed = new Set();
  let query = "";
  let pending = 0;
  let settled = false;
  let unfolded = false;

  const byName = (a, b) => a.localeCompare(b);

  const make = (tag, className, ...content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...content);
    return node;
  };

  const button = (className, ...content) => {
    const node = make("button", className, ...content);
    node.type = "button";
    return node;
  };

  const sourcesOf = (bar) => {
    if (!found.has(bar)) found.set(bar, [...bar.children].map((block) => block.dataset.engine));
    return found.get(bar);
  };

  const cards = () =>
    [...list.querySelectorAll(".so-bar")].map((bar) => ({
      bar,
      card: bar.closest(".result-item, .image-card"),
      sources: sourcesOf(bar),
    }));

  const asked = () =>
    sides
      .flatMap((side) => [
        ...side.querySelectorAll(":is(.engine-performance-panel, .streaming-engine-panel) .engine-stat-row"),
      ])
      .map((line) => ({
        busy: line.matches(".engine-emitting, .engine-retrying"),
        name: line.querySelector(".engine-stat-label")?.textContent.trim() ?? "",
        failed: line.classList.contains("engine-failed"),
        retry: line.querySelector(".engine-retry-link"),
      }));

  const splitAddress = (card) => {
    const host = card.querySelector(".so-host:not([data-split])");
    const cite = card.querySelector(".result-cite");
    if (!host || !cite || !host.textContent) return;
    const address = cite.textContent;
    const at = address.indexOf(host.textContent);
    if (at < 0) return;
    const path = address.slice(at + host.textContent.length).replace(/^[\s/›]+|\/$/g, "").replaceAll("/", " / ");
    cite.title = address;
    cite.textContent = path;
    cite.toggleAttribute("data-long", path.length > 11);
    host.dataset.split = "";
  };

  const levelOf = (voices, answered) => {
    if (voices < 2) return voices;
    const share = voices / answered;
    if (share > 0.85) return 4;
    if (share > 0.6) return 3;
    return share >= 0.4 ? 2 : 1;
  };

  const splitBar = (bar, sources, engines) => {
    bar.replaceChildren(
      ...engines.map((name) => {
        const block = make("i");
        block.dataset.engine = name;
        block.classList.toggle("off", !sources.includes(name) || muted.has(name));
        return block;
      }),
    );
  };

  const solidBar = (bar, share) => {
    const fill = bar.classList.contains("solid") ? bar.firstElementChild : make("i");
    if (!fill.isConnected) bar.replaceChildren(fill);
    fill.style.inlineSize = `${share * 100}%`;
  };

  const paintNames = (card, sources, count) => {
    const names = card.querySelector(".so-proof .result-engines");
    if (!names) return;
    const tags = [...names.querySelectorAll(".result-engine-tag")];
    const sorted = [...tags].sort((a, b) => byName(a.textContent.trim(), b.textContent.trim()));
    if (sorted.some((tag, at) => tag !== tags[at])) names.replaceChildren(...sorted.flatMap((tag) => [tag, " "]).slice(0, -1));
    tags.forEach((tag) => tag.classList.toggle("muted", muted.has(tag.textContent.trim())));
    let share = card.querySelector(".so-share");
    if (count) {
      if (!share) {
        share = button("so-share");
        names.after(share);
      }
      share.textContent = count;
    } else share?.remove();
    const cut = !count && names.scrollWidth > names.clientWidth + 1;
    names.toggleAttribute("data-names", cut);
    if (cut) {
      names.tabIndex = 0;
      names.setAttribute("role", "button");
    } else {
      names.removeAttribute("tabindex");
      names.removeAttribute("role");
    }
    const trigger = count ? share : cut ? names : null;
    if (!trigger) return;
    trigger.dataset.names = JSON.stringify([...sources].sort(byName));
    trigger.setAttribute("aria-haspopup", "true");
    if (!trigger.hasAttribute("aria-expanded")) trigger.setAttribute("aria-expanded", "false");
  };

  const paintCard = ({ bar, card, sources }, engines) => {
    const many = engines.length > MANY;
    const counted = engines.filter((name) => !muted.has(name)).length;
    const voices = sources.filter((name) => !muted.has(name)).length;
    if (many) solidBar(bar, counted ? voices / counted : 0);
    else splitBar(bar, sources, engines);
    bar.classList.toggle("solid", many);
    card.dataset.voices = String(levelOf(voices, counted));
    if (!card.matches(".image-card")) return;
    bar.title = say("engines.share", { count: String(voices), total: String(counted) });
  };

  const engineButton = (name, count) => {
    const total = make("span", "", String(count));
    const node = button("so-engine", make("i"), make("b", "", name), total);
    node.dataset.engine = name;
    node.setAttribute("aria-pressed", String(!muted.has(name)));
    node.title = say(muted.has(name) ? "engines.show" : "engines.hide", { engine: name });
    return node;
  };

  const silentEngine = ({ name, retry }) => {
    const line = make("span", "so-silent", make("i"), make("b", "", name));
    line.title = say("engines.silent", { engine: name });
    if (retry) {
      const again = button("", retry.textContent.trim() || say("engines.retry"));
      again.dataset.retry = name;
      again.addEventListener("click", () => retry.click());
      line.append(again);
    }
    return line;
  };

  const paintRow = (all, engines, failed) => {
    const lit = document.activeElement;
    const back = row.contains(lit)
      ? lit.dataset.engine
        ? `[data-engine="${CSS.escape(lit.dataset.engine)}"]`
        : lit.dataset.retry
          ? `[data-retry="${CSS.escape(lit.dataset.retry)}"]`
          : ".so-all"
      : "";
    const answered = engines.map((name) =>
      engineButton(name, all.filter(({ sources }) => sources.includes(name)).length),
    );
    const silent = [...failed].sort((a, b) => byName(a.name, b.name)).map(silentEngine);
    const total = engines.length + failed.length;
    row.removeAttribute("data-many");
    row.replaceChildren(...answered, ...silent);
    const lines = new Set([...row.children].map((item) => item.offsetTop)).size;
    const folded = total > MANY || lines > 1;
    row.toggleAttribute("data-many", folded);
    if (folded) {
      const text = say(settled ? "engines.answered" : "engines.heard", { count: String(engines.length), total: String(total) });
      const toggle = button("so-all", make("span", "", text));
      const panel = make("div", "so-all-list degoog-scrollbar", ...silent, ...answered);
      toggle.setAttribute("aria-expanded", String(unfolded));
      panel.hidden = !unfolded;
      row.replaceChildren(toggle, panel);
    }
    if (back) row.querySelector(back)?.focus({ preventScroll: true });
  };

  const paintCount = (all) => {
    without.textContent = muted.size
      ? say("engines.without", {
          shown: String(all.filter(({ card }) => card.dataset.voices !== "0").length),
          total: String(all.length),
          engines: [...muted].sort(byName).join(", "),
        })
      : "";
  };

  const paint = () => {
    pending = 0;
    const current = new URLSearchParams(location.search).get("q") ?? "";
    if (current !== query) {
      query = current;
      muted.clear();
      missed.clear();
      settled = false;
      unfolded = false;
    }
    const all = cards().filter(({ card }) => card);
    const heard = new Set(all.flatMap(({ sources }) => sources));
    if (!all.length) {
      missed.clear();
      settled = false;
    }
    settled ||= sides.some((side) => side.querySelector(".engine-performance-panel"));
    const searched = asked()
      .filter(({ name, busy }) => name && (!busy || missed.has(name)))
      .map((line) => ({ ...line, failed: line.failed || line.busy }));
    const failed = searched.filter(({ name, failed: silent }) => silent && !heard.has(name));
    failed.forEach(({ name }) => missed.add(name));
    const silent = new Set(failed.map(({ name }) => name));
    const engines = [
      ...new Set([...searched.map(({ name }) => name).filter((name) => !silent.has(name)), ...heard]),
    ]
      .filter(Boolean)
      .sort(byName);
    const many = engines.length > MANY;
    const counted = engines.filter((name) => !muted.has(name)).length;
    all.forEach((entry) => {
      splitAddress(entry.card);
      paintCard(entry, engines);
    });
    list.toggleAttribute("data-many", many);
    all.forEach(({ card, sources }) => {
      const count = sources.filter((name) => !muted.has(name)).length;
      paintNames(
        card,
        sources,
        many ? say("engines.share", { count: String(count), total: String(counted) }) : "",
      );
    });
    paintRow(all, engines, failed);
    paintCount(all);
  };

  const schedule = () => {
    pending ||= requestAnimationFrame(paint);
  };

  const peek = (name) => {
    list.toggleAttribute("data-peek", !!name);
    list.querySelectorAll(".so-bar").forEach((bar) => {
      bar.classList.toggle("peek", !!name && sourcesOf(bar).includes(name));
      bar.querySelectorAll("[data-engine]").forEach((block) => {
        block.classList.toggle("peek", block.dataset.engine === name);
      });
    });
  };

  row.addEventListener("click", (event) => {
    if (event.target.closest(".so-all")) {
      unfolded = !unfolded;
      paint();
      return;
    }
    const name = event.target.closest(".so-engine")?.dataset.engine;
    if (!name) return;
    if (!muted.delete(name)) muted.add(name);
    peek("");
    paint();
  });
  row.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !unfolded) return;
    unfolded = false;
    paint();
    row.querySelector(".so-all")?.focus();
  });
  row.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse") peek(event.target.closest(".so-engine")?.dataset.engine ?? "");
  });
  row.addEventListener("pointerleave", () => peek(""));

  for (const change of ["results-ready", "results-settled", "list-changed", "sidebar-changed", "filters-changed"]) {
    window.addEventListener(`degoog-${change}`, schedule);
  }
  addEventListener("resize", schedule);
  new ResizeObserver(schedule).observe(row);

  const line = row.closest(".so-count");
  new IntersectionObserver(
    ([{ boundingClientRect: box }]) => line.toggleAttribute("data-stuck", box.height > 0 && box.top < 1),
    { rootMargin: "-1px 0px 0px", threshold: 1 },
  ).observe(line);
  schedule();
}
