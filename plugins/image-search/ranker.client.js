import {
  Stage,
  connect,
  deviceName,
  dot,
  embedImages,
  hashSimilarity,
  loadConfig,
  loadRuntime,
  phash,
  prime,
  textVector,
  warmUp,
  watchStage,
} from "./clip.client.js";
import { openStrip } from "./strip.client.jsx";

const PCT_STAGES = new Set([Stage.Model, Stage.Download]);

const WeakMode = Object.freeze({
  Bottom: "bottom",
  Hide: "hide",
  Keep: "keep",
});

const RANKING_ID = "image-search";
const RESULTS_EVENT = "degoog-results-ready";
const WATCH_MS = 120;
const SETTLED_EVENT = "degoog-results-settled";
const IMAGE_QUERY_EVENT = "degoog-image-query";

const _resultsApi = (timeout = 10000) =>
  new Promise((resolve) => {
    if (window.degoog?.results) return resolve(window.degoog.results);
    const done = () => resolve(window.degoog?.results ?? null);
    window.addEventListener("degoog-results-api-ready", done, { once: true });
    setTimeout(done, timeout);
  });

let _ctx;
let _ranker = null;

const _t = (key, vars) => _ctx.t(`script.${key}`, vars);

const _stopRanker = () => {
  if (!_ranker) return;
  _ranker.stopped = true;
  _ranker.unwatch?.();
  _ranker.unwatchResults?.();
  _ranker.api.setRanking(RANKING_ID, null);
  _ranker.ui?.remove();
  _ranker = null;
};

const _stageText = ({ key, pct, vars }) =>
  pct != null && PCT_STAGES.has(key)
    ? _t(`stages.${key}Pct`, { pct, ...vars })
    : _t(`stages.${key}`, vars);

const _pool = (items, limit, fn) => {
  const slots = items.map(() => {
    let resolve;
    const promise = new Promise((r) => {
      resolve = r;
    });
    return { promise, resolve };
  });
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      slots[i].resolve(await fn(items[i]).catch(() => null));
    }
  };
  for (let w = 0; w < Math.min(limit, items.length); w++) void worker();
  return slots.map((slot) => slot.promise);
};

const _activeOf = (api) => {
  const { query, type, search, image } = api.current();
  if (!image || type !== "images") return null;
  return {
    key: `${image.id}|${query.trim()}|${search}`,
    id: image.id,
    image: image.dataUrl,
    query: image.query,
    text: query.trim(),
  };
};

const _isActiveSearch = (api, active) => _activeOf(api)?.key === active.key;

const _noResults = () => !!document.querySelector("#results-list .no-results");

const _watchResults = (fn) => {
  let timer = 0;
  const kick = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      fn();
    }, WATCH_MS);
  };
  const list = document.getElementById("results-list");
  const observer = list ? new MutationObserver(kick) : null;
  observer?.observe(list, { childList: true, subtree: true });
  window.addEventListener(RESULTS_EVENT, kick);
  return () => {
    clearTimeout(timer);
    observer?.disconnect();
    window.removeEventListener(RESULTS_EVENT, kick);
  };
};

const _waitFor = (selector, timeout = 15000) =>
  new Promise((resolve) => {
    const found = document.querySelector(selector);
    if (found) return resolve(found);
    const obs = new MutationObserver(() => {
      const node = document.querySelector(selector);
      if (!node) return;
      obs.disconnect();
      resolve(node);
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => {
      obs.disconnect();
      resolve(document.querySelector(selector));
    }, timeout);
  });

const _waitForResults = (api, active, fresh, timeout = 20000) =>
  new Promise((resolve) => {
    const ready = () => _isActiveSearch(api, active) && api.list().length > 0;
    const empty = () => _isActiveSearch(api, active) && _noResults();
    if (!fresh && ready()) return resolve(true);
    let timer = 0;
    let unwatch = () => {};
    const finish = () => {
      clearTimeout(timer);
      unwatch();
      resolve(ready());
    };
    unwatch = _watchResults(() => {
      if (ready() || empty()) finish();
    });
    timer = setTimeout(finish, timeout);
  });

const _rankWith = (state, cfg) => {
  const { api, active, scores, ui } = state;

  const thumbs = () => [
    ...new Set(
      api
        .list()
        .map((r) => r.thumbnail)
        .filter(Boolean),
    ),
  ];
  const scoreOf = (r) => (r.thumbnail ? scores.get(r.thumbnail) : undefined);
  const isSame = (s) => s.same >= cfg.sameThreshold;
  const isWeak = (s) => !isSame(s) && s.sim < cfg.matchThreshold;
  const group = (r) => {
    const s = scoreOf(r);
    if (!s) return 2;
    if (isSame(s)) return 0;
    return isWeak(s) ? 3 : 1;
  };

  api.setRanking(RANKING_ID, {
    compare: (a, b) => {
      if (!state.settled || cfg.weakMatches === WeakMode.Keep) return 0;
      return (
        group(a) - group(b) ||
        (scoreOf(b)?.score ?? 0) - (scoreOf(a)?.score ?? 0)
      );
    },
    hidden: (r) => {
      const s = scoreOf(r);
      return (
        cfg.weakMatches === WeakMode.Hide &&
        !state.showHidden &&
        !!s &&
        isWeak(s)
      );
    },
    badge: (r) => {
      const s = scoreOf(r);
      if (!s) return null;
      if (isSame(s)) return { text: _t("same"), tone: "strong" };
      return {
        text: `${Math.round(s.sim * 100)}%`,
        tone: isWeak(s) ? "weak" : undefined,
      };
    },
  });

  const weakKind = () => {
    if (cfg.weakMatches === WeakMode.Hide)
      return state.showHidden ? "shown" : "hidden";
    return cfg.weakMatches === WeakMode.Bottom ? "moved" : "weak";
  };

  const summary = () => {
    const all = thumbs();
    const ranked = all.map((src) => scores.get(src)).filter(Boolean);
    const same = ranked.filter(isSame).length;
    const weak = ranked.filter(isWeak).length;
    const parts = [
      _t("ranked", {
        done: ranked.length,
        total: all.length,
        device: deviceName(state.device),
      }),
    ];
    if (same) parts.push(_t("copies", { count: same }));
    if (weak) parts.push(_t(weakKind(), { count: weak }));
    ui.status(parts.join(" · "));
    ui.bar(false);
    const isHiding = cfg.weakMatches === WeakMode.Hide && weak > 0;
    const label = state.showHidden
      ? _t("hideWeak")
      : _t("showHidden", { count: weak });
    ui.toggle(isHiding ? label : "");
  };

  const settle = () => {
    if (state.busy || state.stopped) return;
    if (api.current().settled !== false) {
      summary();
      return;
    }
    ui.status(
      _t("rankedSoFar", {
        done: scores.size,
        device: deviceName(state.device),
      }),
    );
    ui.bar(null);
  };

  const progress = () => {
    const total = thumbs().length;
    ui.status(
      _t("ranking", {
        device: deviceName(state.device),
        done: scores.size,
        total,
      }),
    );
    ui.bar(total ? Math.round((scores.size / total) * 100) : null);
  };

  let primed;
  let textVec = null;

  const score = (src, vec, raw) => {
    const sim = dot(vec, primed.source);
    scores.set(src, {
      sim,
      same: hashSimilarity(phash(raw), primed.hash),
      score: sim + (textVec ? cfg.textWeight * dot(vec, textVec) : 0),
    });
  };

  const batches = async (todo, pending) => {
    for (let i = 0; i < todo.length && !state.stopped; i += cfg.batchSize) {
      const slice = todo.slice(i, i + cfg.batchSize);
      const loaded = await Promise.all(pending.slice(i, i + cfg.batchSize));
      const ok = slice.filter((_, k) => loaded[k]);
      const raws = loaded.filter(Boolean);
      if (ok.length) {
        const vecs = await embedImages(primed.clip, raws);
        ok.forEach((src, k) => score(src, vecs[k], raws[k]));
      }
      for (const src of slice.filter((_, k) => !loaded[k]))
        scores.set(src, { sim: 0, same: 0, score: -1 });
      api.refresh();
      progress();
    }
  };

  const rank = async () => {
    if (state.stopped) return;
    if (state.busy) {
      state.again = true;
      return;
    }
    if (!_isActiveSearch(api, active)) {
      _stopRanker();
      return;
    }
    state.busy = true;
    try {
      const T = await loadRuntime();
      const todo = thumbs().filter((src) => !scores.has(src));
      if (!todo.length) return;
      state.settled = false;
      const pending = _pool(todo, cfg.fetchConcurrency, (src) =>
        T.RawImage.fromURL(src),
      );
      if (!primed) {
        primed = await prime(active.image);
        textVec = await textVector(primed, active);
        state.device = primed.clip.device;
      }
      state.ranking = true;
      progress();
      await batches(todo, pending);
      if (!state.stopped) {
        state.settled = true;
        api.refresh();
      }
    } catch (err) {
      console.error("[image-search]", err);
      ui.status(_t("rankFailed"));
      ui.bar(false);
    } finally {
      state.busy = false;
      if (state.again && !state.stopped) {
        state.again = false;
        void rank();
      } else if (state.settled) {
        settle();
      }
    }
  };

  return { rank, thumbs, summary, settle };
};

const _startRanker = async (api, active, fresh) => {
  const state = {
    api,
    active,
    scores: new Map(),
    stopped: false,
    busy: false,
    again: false,
    ranking: false,
    settled: false,
    showHidden: false,
    device: "",
    ui: null,
    unwatch: null,
    unwatchResults: null,
  };
  _ranker = state;

  const list = await _waitFor("#results-list");
  if (!list || state.stopped) return;

  let ranker = null;
  state.ui = openStrip(_ctx.show, list.parentElement, {
    image: active.image,
    words: active.text,
    query: active.query,
    onToggle: () => {
      state.showHidden = !state.showHidden;
      api.refresh();
      ranker?.summary();
    },
  });
  list.before(state.ui.el);
  state.unwatch = watchStage((stage) => {
    if (state.ranking) return;
    const waiting = stage.key === Stage.Ready && api.list().length > 0;
    state.ui.status(
      waiting
        ? _t("stages.readyResults", { count: api.list().length })
        : _stageText(stage),
    );
    state.ui.bar(stage.key === Stage.Ready ? null : stage.pct);
  });

  if (!(await _waitForResults(api, active, fresh))) {
    if (_ranker === state) _stopRanker();
    return;
  }
  if (state.stopped) return;

  let cfg;
  try {
    cfg = await loadConfig();
  } catch (err) {
    console.error("[image-search] could not load the ranking settings", err);
    state.ui.status(_t("rankFailed"));
    state.ui.bar(false);
    return;
  }

  ranker = _rankWith(state, cfg);
  state.unwatchResults = _watchResults(() => {
    if (!_isActiveSearch(api, active)) {
      _stopRanker();
      return;
    }
    if (ranker.thumbs().some((src) => !state.scores.has(src)))
      void ranker.rank();
  });
  const onSettled = () => {
    if (_isActiveSearch(api, active) && state.settled) ranker.settle();
  };
  window.addEventListener(SETTLED_EVENT, onSettled);
  const unwatchResults = state.unwatchResults;
  state.unwatchResults = () => {
    unwatchResults();
    window.removeEventListener(SETTLED_EVENT, onSettled);
  };
  if (ranker.thumbs().length) void ranker.rank();
};

const _sync = async () => {
  const api = await _resultsApi();
  if (!api) return;
  const active = _activeOf(api);
  if (!active) {
    _stopRanker();
    return;
  }
  if (_ranker?.active.key === active.key) return;
  const cfg = await loadConfig().catch(() => null);
  if (!cfg?.rank || _ranker?.active.key === active.key) return;
  _stopRanker();
  void warmUp(active);
  void _startRanker(api, active, false);
};

export const rankSearches = (ctx) => {
  _ctx = ctx;
  connect(ctx);
  window.addEventListener(RESULTS_EVENT, () => void _sync());
  window.addEventListener(IMAGE_QUERY_EVENT, (e) => {
    if (!_ranker) return;
    _ranker.active.query = e.detail?.query ?? null;
    _ranker.ui?.query(_ranker.active.query);
  });
  void _sync();
};
