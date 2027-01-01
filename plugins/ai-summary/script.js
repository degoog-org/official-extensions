/**
 * @fccview here - this file is deprecated, please don't maintain it.
 * Sorry for the mess, but I really wanted to make the extension system neater
 * whilst making sure nothing broke for anyone using the old one
 * so this is only here for old degoog versions and old themes.
 *
 * The one you want is index.jsx
 *
 * We plan on removing the old extension system in March 2027, this file goes with it.
 */
(function () {
  const glanceEl = document.getElementById("at-a-glance");
  if (!glanceEl) return;

  const API_BASE = `${window.__DEGOOG_BASE_URL__ || ""}/api/plugin/${__PLUGIN_ID__}`;
  const SUMMARY_URL = `${API_BASE}/stream`;
  const CHAT_URL = `${API_BASE}/chat`;
  const ANIMATIONS_URL = `${API_BASE}/animations.js`;
  const MAX_SOURCES = 6;
  const CITE_GROUP = "(?:\\[[ \\t]*N?\\d+(?:(?:[,\\s]+N?|N)\\d+)*[ \\t]*\\]|【[ \\t]*\\d+(?:[,\\s]+\\d+)*[ \\t]*(?:†[^】\\n]*)?】)";
  const CITE_RUN_RE = new RegExp(`${CITE_GROUP}(?:[ \\t]*,?[ \\t]*${CITE_GROUP})*`, "g");
  const CITE_NUMBER_RE = /(?<!†[^】]*)\d+/g;
  const HIGHLIGHT_MAX = 200;
  const HIGHLIGHT_RE = /==([^=]+)==/g;
  const STRAY_CITE_RE = /(^|[^\w\]])[ \t]*\[(?:N|S\d+)\][ \t]*(?=(.?))/gm;

  const INNER_TAG_RE = /<\|inner_prefix\|>[\s\S]*?(?:<\|inner_suffix\|>\s*(?:\{[\s\S]*\}\s*$)?|$)|<\|[a-z_]+\|>/g;
  const TOOL_MARKUP_RE = /<tool_call(?:\s[^>]*)?>[\s\S]*?(?:<\/tool_call>|$)/gi;
  const WEB_URL_RE = /^https?:\/\//i;

  const dropStrayCites = (text) =>
    text.replace(STRAY_CITE_RE, (_, before, next) => {
      const keep = before === "\n" || before === "" || /\s/.test(before) ? before : before + " ";
      return /[.,;:!?)]/.test(next) || next === "" || next === "\n" ? keep.trimEnd() : keep;
    });

  let history = [];
  let sources = [];
  let newTab = false;
  let followUpBusy = false;
  let summaryRetryBusy = false;
  let animations = null;

  const loadAnimations = () =>
    (animations ??= import(ANIMATIONS_URL).catch(() => {
      animations = null;
      return null;
    }));

  const escapeHtml = (s) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const getQuery = () => new URLSearchParams(window.location.search).get("q") || "";

  const browserLanguage = () => (navigator.language || "").split("-")[0].toLowerCase();

  const collectResults = () => {
    const items = document.querySelectorAll("#results-list .result-item");
    const out = [];
    let i = 0;
    for (const el of items) {
      if (i >= MAX_SOURCES) break;
      const title = (el.querySelector(".result-title")?.textContent || "").trim();
      const snippet = (el.querySelector(".result-snippet")?.textContent || "").trim();
      const url = el.querySelector("a[href]")?.getAttribute("href") || "";
      if (!title && !snippet) continue;
      i++;
      out.push({ title, snippet, url });
    }
    return out;
  };

  const hostOf = (url) => {
    try {
      return new URL(url, window.location.origin).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  };

  const brokenIconSrcs = new Set();

  const faviconHtml = (src) =>
    src.f && !brokenIconSrcs.has(src.f)
      ? `<img class="glance-ai-cite-favicon" src="${escapeHtml(src.f)}" alt="" width="14" height="14">`
      : "";

  const hostLabel = (src) => src.h || hostOf(src.u) || src.u;

  const ICON_SELECTOR = ".glance-ai-stack-icon, .glance-ai-rail-icon, .glance-ai-cite-favicon";

  const dropIcon = (img) => {
    brokenIconSrcs.add(img.getAttribute("src"));
    img.remove();
  };

  const dropBrokenIcon = (e) => {
    if (e.target instanceof HTMLImageElement && e.target.matches(ICON_SELECTOR)) dropIcon(e.target);
  };

  const hydrateIcons = (root) => {
    root.querySelectorAll(ICON_SELECTOR).forEach((img) => {
      if (img.complete && img.naturalWidth === 0) dropIcon(img);
    });
  };

  const TOOL_KEYS = new Set(["tool-search", "tool-read", "tool-other"]);

  const toolLine = (status) => {
    if (!status || !TOOL_KEYS.has(status.key)) return "";
    return t(`ai-summary-slot.${status.key}`, { detail: status.detail || "" });
  };

  const asSource = (src) => {
    const i = Number(src?.i);
    if (!Number.isInteger(i) || typeof src.u !== "string" || !WEB_URL_RE.test(src.u)) return null;
    return { i, u: src.u, t: String(src.t || ""), h: String(src.h || ""), s: String(src.s || ""), f: "" };
  };

  const listOf = (v) => (Array.isArray(v) ? v : []);

  const addSources = (incoming) => {
    const known = new Set(sources.map((s) => s.i));
    for (const src of listOf(incoming).map(asSource)) {
      if (!src || known.has(src.i)) continue;
      known.add(src.i);
      sources.push(src);
    }
  };

  const pickSrcs = (nums) => {
    const map = new Map(sources.map((s) => [s.i, s]));
    const seen = new Set();
    const out = [];
    for (const n of nums) {
      const src = map.get(parseInt(n, 10));
      if (!src) continue;
      const key = src.h || src.u;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(src);
    }
    return out;
  };

  const citeChip = (picked) => {
    const head = picked[0];
    const extra = picked.length - 1;
    return (
      '<button type="button" class="glance-ai-cite" ' +
      `data-cite-ns="${picked.map((s) => s.i).join(",")}">` +
      faviconHtml(head) +
      `<span class="glance-ai-cite-host">${escapeHtml(hostLabel(head))}</span>` +
      (extra > 0 ? `<span class="glance-ai-cite-more">+${extra}</span>` : "") +
      "</button>"
    );
  };

  const CODE_SEG_RE =
    /(?<=^|\n)[ \t]*(([`~])\2{2,})[\s\S]*?(?:\n[ \t]*\1\2*[ \t]*(?=\n|$)|$)|(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\3(?!`)/g;

  const shelterCode = (text, transform) => {
    const keep = [];
    const sheltered = text.replace(CODE_SEG_RE, (seg) =>
      `\uE000${keep.push(seg) - 1}\uE001`);
    const restore = (s) => s.replace(/\uE000(\d+)\uE001/g, (m, i) => keep[+i] ?? m);
    return restore(transform(sheltered, restore));
  };

  const injectCites = (text) => {
    if (!sources.length) return text;
    return shelterCode(text, (safe) => safe.replace(CITE_RUN_RE, (run) => {
      const picked = pickSrcs(run.match(CITE_NUMBER_RE) || []);
      return picked.length ? citeChip(picked) : run;
    }));
  };

  const injectMarks = (text) =>
    shelterCode(text, (safe, restore) =>
      safe.replace(HIGHLIGHT_RE, (_, inner) => {
        const full = restore(inner);
        return full.length <= HIGHLIGHT_MAX && !full.includes("\n")
          ? `<mark class="glance-ai-key">${inner}</mark>`
          : inner;
      })
    );

  const renderRich = (text) => {
    const enriched = injectCites(injectMarks(dropStrayCites(text.replace(INNER_TAG_RE, "").replace(TOOL_MARKUP_RE, ""))));
    const md = window.__degoogMd;
    if (md) return md.block(enriched);
    return escapeHtml(enriched).replace(/\n/g, "<br>");
  };

  const retargetLinks = (root) => {
    if (!newTab) return;
    root.querySelectorAll("a[href]").forEach((a) => {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    });
  };

  const paintRich = (el, text) => {
    el.innerHTML = renderRich(text);
    retargetLinks(el);
  };

  const autoResize = (el) => {
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  };

  const parseSrcs = (box) => {
    try {
      return JSON.parse(box.dataset.sources || "[]");
    } catch {
      return [];
    }
  };

  const skeletonHtml = () =>
    '<div class="glance-ai-skeleton" aria-hidden="true">' +
    '<div class="skeleton-line skeleton-line--snippet"></div>' +
    '<div class="skeleton-line skeleton-line--snippet"></div>' +
    '<div class="skeleton-line skeleton-line--snippet-short"></div>' +
    "</div>";

  const writingHtml = () =>
    '<div class="glance-ai-writing" aria-label="' + escapeHtml(t("ai-summary-slot.writing") || "writing") + '">' +
    "<span></span><span></span><span></span></div>";

  const mountThinking = (anchor, position) => {
    const label = document.createElement("div");
    label.className = "glance-ai-thinking-label";
    label.textContent = t("ai-summary-slot.thinking");
    const stream = document.createElement("div");
    stream.className = "glance-ai-thinking-stream";
    if (position === "before") {
      anchor.parentNode.insertBefore(label, anchor);
      anchor.parentNode.insertBefore(stream, anchor);
    } else {
      anchor.appendChild(label);
      anchor.appendChild(stream);
    }
    return { label, stream };
  };

  const clearPending = (root) => {
    root.querySelectorAll(".glance-ai-skeleton, .glance-ai-writing")
      .forEach((el) => el.remove());
  };

  const clearTransient = (root) => {
    root.querySelectorAll(".glance-ai-thinking-stream, .glance-ai-thinking-label, .glance-ai-skeleton, .glance-ai-writing")
      .forEach((el) => el.remove());
  };

  const consumeSse = async (res, handlers) => {
    if (!res.ok || !res.body) {
      handlers.onError("Stream failed");
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let evt;
    let data = "";
    const flush = () => {
      if (!data.length) {
        evt = undefined;
        return;
      }
      const payload = data.replace(/\n$/, "");
      let parsed = {};
      try {
        parsed = JSON.parse(payload);
      } catch { }
      if (evt === "delta") handlers.onDelta(parsed.text || "");
      else if (evt === "thinking") handlers.onThinking(parsed.text || "");
      else if (evt === "tool") handlers.onTool(parsed);
      else if (evt === "tool_result") handlers.onToolResult(parsed);
      else if (evt === "discard") handlers.onDiscard();
      else if (evt === "sources") addSources(parsed.sources);
      else if (evt === "done") handlers.onDone(parsed);
      else if (evt === "error") handlers.onError(parsed.message || "Stream error");
      evt = undefined;
      data = "";
    };
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, "");
        buf = buf.slice(nl + 1);
        if (line === "") {
          flush();
          continue;
        }
        if (line.startsWith(":")) continue;
        if (line.startsWith("event:")) evt = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).replace(/^ /, "") + "\n";
      }
    }
    flush();
  };

  const runStream = ({ url, payload, onFirstText, onComplete, onFail, target, thinkAnchor, thinkPos, tracker }) => {
    let textBuf = "";
    let thinkBuf = "";
    let started = false;
    let thinking = null;
    const transientRoot = thinkPos === "before" && thinkAnchor?.parentNode ? thinkAnchor.parentNode : target;

    let paintFrame = 0;
    const schedulePaint = () => {
      if (paintFrame) return;
      paintFrame = requestAnimationFrame(() => {
        paintFrame = 0;
        paintRich(target, textBuf);
      });
    };
    const cancelPaint = () => {
      cancelAnimationFrame(paintFrame);
      paintFrame = 0;
    };

    const handlers = {
      onDelta: (chunk) => {
        if (!started) {
          started = true;
          clearTransient(transientRoot);
          thinking = null;
          onFirstText();
        }
        textBuf += chunk;
        schedulePaint();
      },
      onThinking: (text) => {
        if (started || !text) return;
        if (!thinking) {
          clearPending(target);
          thinking = mountThinking(thinkAnchor || target, thinkPos || "append");
        }
        thinkBuf += text;
        thinking.stream.textContent = thinkBuf;
        thinking.stream.scrollTop = thinking.stream.scrollHeight;
      },
      onTool: (status) => {
        tracker?.start(status);
        const line = toolLine(status);
        if (line) handlers.onThinking((thinkBuf ? "\n" : "") + line);
      },
      onToolResult: (result) => {
        addSources(result?.sources);
        tracker?.result(result);
      },
      onDiscard: () => {
        if (!started) return;
        cancelPaint();
        started = false;
        textBuf = "";
        thinkBuf = "";
        target.innerHTML = skeletonHtml();
      },
      onDone: (info) => {
        cancelPaint();
        clearTransient(transientRoot);
        if (!textBuf.trim()) {
          tracker?.finish("", info);
          onFail(t("ai-summary-slot.no-response"));
          return;
        }
        tracker?.finish(textBuf, info);
        onComplete(textBuf);
      },
      onError: (msg) => {
        cancelPaint();
        clearTransient(transientRoot);
        tracker?.finish("", {});
        onFail(msg || t("ai-summary-slot.request-failed"));
      },
    };

    return (async () => {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        await consumeSse(res, handlers);
      } catch {
        handlers.onError(t("ai-summary-slot.request-failed"));
      }
    })();
  };

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };

  const sitesLabel = (n) =>
    n === 1 ? t("ai-summary-slot.site", { n }) : t("ai-summary-slot.sites", { n });

  const citedIn = (text) => new Set((text.match(CITE_RUN_RE) || []).flatMap((run) => run.match(CITE_NUMBER_RE) || []).map(Number));

  const sumCount = (list) => list.reduce((n, r) => n + (Number(r.count) || 0), 0);

  const knownEmpty = (list) => list.length > 0 && list.every((r) => r.count === 0);

  const activityText = (state) => {
    if (state.live) return toolLine(state.live);
    const searches = state.results.filter((r) => r.key === "tool-search");
    const reads = state.results.filter((r) => r.key === "tool-read");
    const parts = [];
    const searched = searches.filter((r) => r.ok);
    if (knownEmpty(searched)) parts.push(t("ai-summary-slot.activity-search-empty"));
    else if (searched.length > 1) parts.push(t("ai-summary-slot.activity-searched-n", { n: searched.length }));
    else if (searched.length) parts.push(t("ai-summary-slot.activity-searched"));
    else if (searches.length) parts.push(t("ai-summary-slot.activity-search-failed"));
    const readOk = reads.filter((r) => r.ok);
    const pages = sumCount(readOk) || readOk.filter((r) => r.count == null).length;
    if (pages === 1) parts.push(t("ai-summary-slot.activity-read-one"));
    else if (pages > 1) parts.push(t("ai-summary-slot.activity-read-n", { n: pages }));
    else if (reads.length) parts.push(t("ai-summary-slot.activity-read-failed"));
    if (!parts.length && state.done && state.toolsOn) parts.push(t("ai-summary-slot.activity-none"));
    return parts.join(" · ");
  };

  const stackBubble = (src) => {
    if (src.f) {
      const img = el("img", "glance-ai-stack-icon");
      img.src = src.f;
      img.alt = "";
      img.width = 18;
      img.height = 18;
      return img;
    }
    const bubble = el("span", "glance-ai-stack-icon glance-ai-stack-letter", (hostLabel(src)[0] || "?").toUpperCase());
    bubble.setAttribute("aria-hidden", "true");
    return bubble;
  };

  const tagsOf = (entry) => {
    const tags = [];
    if (entry.read) tags.push(t("ai-summary-slot.source-read"));
    else if (entry.found) tags.push(t("ai-summary-slot.source-found"));
    if (entry.cited) tags.push(t("ai-summary-slot.source-cited"));
    return tags.join(" · ");
  };

  const toolCard = (entry) => {
    const src = entry.src;
    const card = el("a", "glance-ai-rail-card glance-ai-rail-card--tool");
    card.href = src.u;
    card.target = "_blank";
    card.rel = newTab ? "noopener noreferrer" : "noopener";
    const head = el("span", "glance-ai-rail-head");
    head.appendChild(el("span", "glance-ai-rail-host", hostLabel(src)));
    card.append(head, el("span", "glance-ai-rail-title", src.t || hostLabel(src)));
    const tags = tagsOf(entry);
    if (tags) card.appendChild(el("span", "glance-ai-rail-tags", tags));
    return card;
  };

  const bindRail = (toggle, rail) =>
    toggle.addEventListener("click", () => {
      const open = rail.hidden;
      rail.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    });

  const newTracker = ({ statusEl, head, toggle, rail, stackEl, labelEl }) => {
    const state = { live: null, results: [], picked: new Map(), done: false, toolsOn: false };
    const render = () => {
      const text = activityText(state);
      statusEl.textContent = text;
      statusEl.hidden = !text;
      statusEl.dataset.live = state.live ? "1" : "0";
      const entries = [...state.picked.values()];
      rail.querySelectorAll(".glance-ai-rail-card--tool").forEach((card) => card.remove());
      entries.forEach((entry) => rail.appendChild(toolCard(entry)));
      labelEl.textContent = sitesLabel(entries.length);
      stackEl.replaceChildren(...entries.slice(0, 3).map((e) => stackBubble(e.src)));
      toggle.hidden = !entries.length;
      head.hidden = !text && !entries.length;
    };
    return {
      start: (status) => {
        state.live = status;
        render();
      },
      result: (result) => {
        if (!result || typeof result !== "object") return;
        state.live = null;
        state.results.push(result);
        for (const src of listOf(result.sources).map(asSource)) {
          if (!src) continue;
          const entry = state.picked.get(src.i) ?? { src, read: false, found: false, cited: false };
          if (result.key === "tool-read") entry.read = true;
          if (result.key === "tool-search") entry.found = true;
          state.picked.set(src.i, entry);
        }
        render();
      },
      finish: (text, info) => {
        state.live = null;
        state.done = true;
        state.toolsOn = Boolean(info?.tools);
        const cited = citedIn(text || "");
        state.picked.forEach((entry, i) => (entry.cited = cited.has(i)));
        render();
      },
    };
  };

  const followUpTurn = (box) => {
    const turn = box.querySelector(".glance-ai-turn-template")?.content.firstElementChild?.cloneNode(true);
    if (!turn) {
      const reply = el("div", "glance-ai-reply");
      return { turn: reply, reply, tracker: null };
    }
    const toggle = turn.querySelector(".glance-ai-sources-toggle");
    const rail = turn.querySelector(".glance-ai-rail");
    bindRail(toggle, rail);
    const tracker = newTracker({
      statusEl: turn.querySelector(".glance-ai-activity"),
      head: turn.querySelector(".glance-ai-turn-head"),
      toggle,
      rail,
      stackEl: turn.querySelector(".glance-ai-stack"),
      labelEl: turn.querySelector(".glance-ai-sources-label"),
    });
    return { turn, reply: turn.querySelector(".glance-ai-reply"), tracker };
  };

  const MAX_SUMMARY_HEIGHT = 160;

  const retryButton = (onRetry) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "glance-ai-retry";
    btn.textContent = t("ai-summary-slot.retry");
    btn.addEventListener("click", () => {
      btn.remove();
      onRetry();
    });
    return btn;
  };

  const openChat = (box, focusInput = false) => {
    const chatWrap = box.querySelector(".glance-ai-chat");
    const input = box.querySelector(".glance-ai-input");
    if (chatWrap) chatWrap.hidden = false;
    if (focusInput && input) input.focus({ preventScroll: true });
  };

  const streamSummary = async (box, readResults = collectResults) => {
    const target = box.querySelector(".glance-snippet");
    const bodyEl = box.querySelector(".glance-ai-body");
    const expandBtn = box.querySelector(".glance-ai-expand");
    const collapseBtn = box.querySelector(".glance-ai-collapse");
    const robot = box.querySelector(".glance-ai-title .fa-robot");
    if (!target) return;

    if (expandBtn) expandBtn.hidden = false;
    if (collapseBtn) collapseBtn.hidden = true;
    if (bodyEl) bodyEl.classList.add("glance-ai-body--clamped");

    let streamDone = false;
    let expanded = false;
    let needsClamp = true;
    let focusInputOnComplete = false;
    let squashed = false;

    let stopTyping = null;

    const playFx = (name) => loadAnimations().then((fx) => fx?.[name]?.(robot));
    const endTyping = () => {
      const pending = stopTyping;
      stopTyping = null;
      pending?.then((stop) => stop?.());
    };

    const applyExpand = (open, focusInput = false) => {
      expanded = open;
      if (open && squashed) {
        squashed = false;
        playFx("revive");
      }
      if (!bodyEl) return;
      if (expandBtn) expandBtn.hidden = open;
      if (collapseBtn) collapseBtn.hidden = !open;
      if (open) {
        bodyEl.classList.remove("glance-ai-body--clamped");
        if (streamDone) {
          focusInputOnComplete = false;
          openChat(box, focusInput);
        } else if (focusInput) focusInputOnComplete = true;
        return;
      }
      focusInputOnComplete = false;
      const chatWrap = box.querySelector(".glance-ai-chat");
      if (chatWrap) chatWrap.hidden = true;
      if (needsClamp) bodyEl.classList.add("glance-ai-body--clamped");
    };

    const wiring = new AbortController();
    const { signal } = wiring;
    expandBtn?.addEventListener("click", () => applyExpand(true, true), { signal });
    collapseBtn?.addEventListener("click", () => applyExpand(false), { signal });
    bodyEl?.addEventListener("focusin", ({ target: focused }) => {
      if (!bodyEl.classList.contains("glance-ai-body--clamped") || !focused.matches(":focus-visible")) return;
      applyExpand(true);
      bodyEl.scrollTop = 0;
    }, { signal });
    robot?.addEventListener("click", () => {
      if (target.dataset.state !== "done") return;
      if (squashed) return applyExpand(true);
      if (!expanded) return;
      applyExpand(false);
      squashed = true;
      playFx("knockOut");
    }, { signal });

    const query = getQuery();
    const results = readResults();
    if (!query || results.length === 0) return;

    playFx("hop");

    await runStream({
      url: SUMMARY_URL,
      payload: { query, results, language: browserLanguage() },
      target,
      onFirstText: () => {
        stopTyping = playFx("typing");
        target.dataset.state = "streaming";
        target.innerHTML = writingHtml();
      },
      onComplete: (text) => {
        endTyping();
        streamDone = true;
        target.dataset.state = "done";
        paintRich(target, text);
        initFollowUp(box, text);
        requestAnimationFrame(() => {
          needsClamp = !!(bodyEl && bodyEl.scrollHeight > MAX_SUMMARY_HEIGHT);
          const focusInput = focusInputOnComplete && document.hasFocus() &&
            (document.activeElement === document.body || document.activeElement === expandBtn || document.activeElement === box);
          focusInputOnComplete = false;
          if (!needsClamp || expanded) applyExpand(true, focusInput);
        });
      },
      onFail: (msg) => {
        endTyping();
        streamDone = true;
        if (box.dataset.hideOnError === "1") {
          box.remove();
          return;
        }
        target.dataset.state = "error";
        target.textContent = msg;
        target.appendChild(document.createTextNode(" "));
        target.appendChild(retryButton(() => {
          if (summaryRetryBusy) return;
          summaryRetryBusy = true;
          wiring.abort();
          target.dataset.state = "pending";
          box.tabIndex = -1;
          box.focus({ preventScroll: true });
          target.innerHTML = skeletonHtml();
          void streamSummary(box, readResults).finally(() => {
            summaryRetryBusy = false;
          });
        }));
        if (bodyEl) bodyEl.classList.remove("glance-ai-body--clamped");
        if (expandBtn) expandBtn.hidden = true;
        if (collapseBtn) collapseBtn.hidden = true;
      },
    });
  };

  const followUpSystem = () => {
    const ctxBlock = sources.map((s) => `[${s.i}] ${s.t}\n${s.u}`).join("\n\n");
    return {
      role: "system",
      content:
        "You are a helpful assistant. The user searched for: " +
        JSON.stringify(getQuery()) +
        ". Sources available, cite them by number like [1]:\n\n" +
        ctxBlock +
        "\n\nYou already gave a summary. Now the user wants to dive deeper. Answer follow-ups conversationally and concisely. Cite a source by its number in brackets, like [1], when you use it.",
    };
  };

  const initFollowUp = (box, initialSummary) => {
    history = [followUpSystem(), { role: "assistant", content: initialSummary }];

    const input = box.querySelector(".glance-ai-input");
    const messagesEl = box.querySelector(".glance-ai-messages");
    if (!input || !messagesEl) return;

    input.addEventListener("input", () => autoResize(input));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendFollowUp(box, input, messagesEl);
      }
    });
  };

  const sendFollowUp = async (box, input, messagesEl) => {
    const text = input.value.trim();
    if (!text || followUpBusy) return;
    const userDiv = document.createElement("div");
    userDiv.className = "glance-ai-reply glance-ai-user";
    userDiv.textContent = text;
    messagesEl.appendChild(userDiv);
    history[0] = followUpSystem();
    history.push({ role: "user", content: text });
    input.value = "";
    autoResize(input);
    messagesEl.querySelectorAll(".glance-ai-retry").forEach((btn) => btn.remove());

    const attempt = async () => {
      followUpBusy = true;
      const { turn, reply, tracker } = followUpTurn(box);
      reply.dataset.state = "pending";
      reply.innerHTML = skeletonHtml();
      messagesEl.appendChild(turn);

      await runStream({
        url: CHAT_URL,
        payload: { messages: history, language: browserLanguage(), sources },
        target: reply,
        tracker,
        thinkAnchor: reply,
        thinkPos: "before",
        onFirstText: () => {
          reply.dataset.state = "streaming";
          reply.innerHTML = writingHtml();
        },
        onComplete: (out) => {
          history.push({ role: "assistant", content: out });
          reply.dataset.state = "done";
          paintRich(reply, out);
        },
        onFail: (msg) => {
          reply.dataset.state = "error";
          reply.remove();
          const err = document.createElement("div");
          err.className = "glance-ai-typing";
          err.textContent = msg;
          err.appendChild(document.createTextNode(" "));
          err.appendChild(retryButton(() => {
            if (followUpBusy) return;
            turn.remove();
            void attempt();
          }));
          turn.appendChild(err);
        },
      }).finally(() => {
        followUpBusy = false;
      });
    };

    await attempt();
  };

  const popEl = (() => {
    const el = document.createElement("div");
    el.className = "glance-ai-pop";
    document.body.appendChild(el);
    return el;
  })();

  let pinnedCite = null;

  const closePop = () => {
    pinnedCite?.classList.remove("glance-ai-cite--open");
    pinnedCite = null;
    popEl.classList.remove("glance-ai-pop--visible", "glance-ai-pop--pinned");
  };

  const srcRow = (src) => {
    return (
      `<a class="glance-ai-pop-row" href="${escapeHtml(src.u)}" target="_blank" rel="${newTab ? "noopener noreferrer" : "noopener"}">` +
      '<span class="glance-ai-pop-head">' +
      faviconHtml(src) +
      `<span class="glance-ai-pop-host">${escapeHtml(hostLabel(src))}</span>` +
      "</span>" +
      (src.t ? `<span class="glance-ai-pop-title">${escapeHtml(src.t)}</span>` : "") +
      (src.s ? `<span class="glance-ai-pop-snippet">${escapeHtml(src.s)}</span>` : "") +
      "</a>"
    );
  };

  const placePop = (cite) => {
    const anchor = cite.getBoundingClientRect();
    const pop = popEl.getBoundingClientRect();
    const top = anchor.top - 8 >= pop.height
      ? anchor.top - pop.height - 6
      : anchor.bottom + 6;
    const left = Math.min(
      Math.max(anchor.left, 8),
      Math.max(8, window.innerWidth - pop.width - 8),
    );
    popEl.style.top = top + "px";
    popEl.style.left = left + "px";
  };

  const openPop = (cite, pinned) => {
    const nums = (cite.dataset.citeNs || "").split(",");
    const picked = pickSrcs(nums);
    if (!picked.length) return;
    popEl.innerHTML =
      (picked.length > 1
        ? `<div class="glance-ai-pop-label">${escapeHtml(t("ai-summary-slot.sources"))}</div>`
        : "") + picked.map(srcRow).join("");
    popEl.classList.add("glance-ai-pop--visible");
    popEl.classList.toggle("glance-ai-pop--pinned", !!pinned);
    requestAnimationFrame(() => placePop(cite));
  };

  glanceEl.addEventListener("error", dropBrokenIcon, true);
  popEl.addEventListener("error", dropBrokenIcon, true);

  glanceEl.addEventListener("pointerover", (e) => {
    if (pinnedCite || e.pointerType === "touch") return;
    const cite = e.target.closest(".glance-ai-cite");
    if (cite) openPop(cite, false);
    else if (!popEl.contains(e.target)) closePop();
  });

  glanceEl.addEventListener("pointerout", (e) => {
    if (pinnedCite || e.pointerType === "touch") return;
    const cite = e.target.closest(".glance-ai-cite");
    if (!cite || cite.contains(e.relatedTarget)) return;
    closePop();
  });

  glanceEl.addEventListener("click", (e) => {
    const cite = e.target.closest(".glance-ai-cite");
    if (!cite) return;
    e.preventDefault();
    e.stopPropagation();
    if (pinnedCite === cite) {
      closePop();
      return;
    }
    pinnedCite?.classList.remove("glance-ai-cite--open");
    pinnedCite = cite;
    cite.classList.add("glance-ai-cite--open");
    openPop(cite, true);
  });

  document.addEventListener("click", (e) => {
    if (!pinnedCite || popEl.contains(e.target)) return;
    closePop();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pinnedCite) closePop();
  });

  window.addEventListener("scroll", () => {
    if (pinnedCite) placePop(pinnedCite);
  }, { passive: true });

  const initRail = (box) => {
    const toggle = box.querySelector(".glance-ai-sources-toggle");
    const rail = box.querySelector(".glance-ai-rail");
    if (toggle && rail) bindRail(toggle, rail);
  };

  const panelResults = (box) =>
    parseSrcs(box).map((src) => ({ title: src.t, snippet: src.s, url: src.u }));

  const initAsk = (box) => {
    const askBtn = box.querySelector(".glance-ai-ask");
    const wrap = box.querySelector(".glance-ai-summary-wrap");
    askBtn?.addEventListener("click", () => {
      wrap.hidden = false;
      box.focus({ preventScroll: true });
      askBtn.remove();
      void streamSummary(box, () => panelResults(box));
    }, { once: true });
  };

  const bootBox = (box) => {
    if (box.dataset.chatInit) return;
    box.dataset.chatInit = "1";
    sources = parseSrcs(box);
    newTab = box.dataset.newTab === "1";
    retargetLinks(box);
    hydrateIcons(box);
    initRail(box);
    if (box.dataset.stream === "1") streamSummary(box);
    else initAsk(box);
  };

  const observer = new MutationObserver(() => {
    const box = glanceEl.querySelector(".glance-ai");
    if (box) bootBox(box);
  });
  observer.observe(glanceEl, { childList: true, subtree: true });

  const existing = glanceEl.querySelector(".glance-ai");
  if (existing) bootBox(existing);
})();

