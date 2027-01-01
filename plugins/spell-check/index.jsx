import { extension } from "degoog";

const YANDEX_SPELLER =
  "https://speller.yandex.net/services/spellservice.json/checkText";
const CORRECTION_TTL_MS = 15_000;
const MAX_CORRECTIONS = 500;
const CACHE_TTL_MS = 120_000;
const TRIGGER_WAIT_MS = 2_000;
const REQUEST_TIMEOUT_MS = 5_000;
const DEFAULT_MAX_WAIT_MS = 1_500;
const SKIP_MS = 30_000;
const BANG = /^!/;
const MIN_WORDS = 2;
const LONG_WORD_LENGTH = 9;

const _corrections = new Map();
const _pending = new Map();
const _skipOnce = new Set();

const _waitUpTo = (promise, ms) => {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

const _editDistance = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
};

const _changesWord = (error) =>
  error.s[0].toLowerCase() !== error.word.toLowerCase();

const _isSureFix = (error) => {
  const word = error.word.toLowerCase();
  const fix = error.s[0].toLowerCase();
  if (/\s/.test(fix)) return false;
  const edits = _editDistance(word, fix);
  return edits > 0 && edits <= (word.length >= LONG_WORD_LENGTH ? 2 : 1);
};

const _applyFixes = (query, errors, accept) => {
  let out = query;
  let offset = 0;
  for (const error of errors) {
    if (!error.s?.length || !accept(error)) continue;
    const start = error.pos + offset;
    const fix = error.s[0];
    out = out.slice(0, start) + fix + out.slice(start + error.len);
    offset += fix.length - error.len;
  }
  return out;
};

const _check = async (q, ctx) => {
  const lang = (ctx.settings.language || "en").split(/[-_]/)[0].toLowerCase();
  const cache = ctx.useCache("corrections", CACHE_TTL_MS);
  const key = `${lang}:${q}`;
  const hit = await cache.get(key);
  if (typeof hit?.suggested === "string") return hit;

  const unchanged = { query: q, suggested: q };
  try {
    const res = await ctx.fetch(
      `${YANDEX_SPELLER}?text=${encodeURIComponent(q)}&lang=${lang}`,
      {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    if (!res.ok) return unchanged;
    const errors = await res.json();
    if (!Array.isArray(errors)) return unchanged;
    const result = {
      query: _applyFixes(q, errors, _isSureFix),
      suggested: _applyFixes(q, errors, _changesWord),
    };
    await cache.set(key, result);
    return result;
  } catch (err) {
    console.warn(
      `[spell-check] Yandex Speller request failed: ${err.code ?? err.name}`,
    );
    return unchanged;
  }
};

const _remember = (q, { query, suggested }) => {
  const sure = query !== q;
  const corrected = sure ? query : suggested;
  if (corrected === q) return;
  const entry = {
    corrected,
    sure,
    expiresAt: Date.now() + CORRECTION_TTL_MS,
  };
  _corrections.delete(q);
  _corrections.set(q, entry);
  if (_corrections.size > MAX_CORRECTIONS)
    _corrections.delete(_corrections.keys().next().value);
  const forget = setTimeout(() => {
    if (_corrections.get(q) === entry) _corrections.delete(q);
  }, CORRECTION_TTL_MS);
  forget.unref?.();
};

const _correctionOf = (query) => {
  const entry = _corrections.get(query);
  return entry && Date.now() < entry.expiresAt ? entry : null;
};

const _intercept = async (query, ctx) => {
  const q = query.trim();
  if (!q || BANG.test(q) || q.split(/\s+/).length < MIN_WORDS) return { query };

  if (_skipOnce.delete(q)) {
    _corrections.delete(q);
    return { query };
  }

  let promise = _pending.get(q);
  if (!promise) {
    promise = _check(q, ctx);
    _pending.set(q, promise);
    const clear = () => {
      if (_pending.get(q) === promise) _pending.delete(q);
    };
    promise.then(clear, clear);
  }

  const { suggestOnly, maxWaitMs } = ctx.settings;
  const result = suggestOnly ? null : await _waitUpTo(promise, maxWaitMs);
  if (result) {
    _remember(q, result);
    return { query: result.query };
  }

  promise.then(
    ({ suggested }) => _remember(q, { query: q, suggested }),
    (err) =>
      console.warn(
        `[spell-check] late correction failed: ${err.code ?? err.name}`,
      ),
  );
  return { query };
};

const _searchUrl = (query, ctx) =>
  `${ctx.apiBase.split("/api/plugin/")[0]}/search?q=${encodeURIComponent(query)}`;

const ShowingResults = ({ corrected, original }, ctx) => (
  <div class="spell-check-notice">
    {ctx.t("template.showingResultsFor")} <strong>{corrected}</strong> <br />
    <a href={_searchUrl(original, ctx)} data-spell-original={original}>
      {ctx.t("template.searchInsteadFor")} <em>{original}</em>
    </a>
  </div>
);

const DidYouMean = ({ corrected }, ctx) => (
  <div class="spell-check-notice">
    {ctx.t("template.didYouMean")}{" "}
    <a href={_searchUrl(corrected, ctx)}>
      <strong>{corrected}</strong>
    </a>
    ?
  </div>
);

export default extension({
  id: "spell-check",
  name: "Spell Check",
  description:
    "Intercepts search queries and corrects spelling using Yandex Speller.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "language",
      label: "Language",
      type: "text",
      default: "en",
      placeholder: "en",
      description: "Language code passed to Yandex Speller (en, ru, uk).",
    },
    {
      key: "suggestOnly",
      label: "Only suggest corrections",
      type: "toggle",
      description:
        "Always search exactly what was typed and show the correction as Did you mean, instead of rewriting the search.",
    },
    {
      key: "maxWaitMs",
      label: "Maximum wait (ms)",
      type: "number",
      min: 0,
      max: REQUEST_TIMEOUT_MS,
      default: DEFAULT_MAX_WAIT_MS,
      description:
        "How long a search waits for Yandex Speller before it runs as typed. A fix that arrives later is shown as Did you mean.",
    },
  ],
  interceptor: {
    intercept: _intercept,
  },
  slot: {
    description: "Shows a correction banner when a query was spell-checked.",
    position: "at-a-glance",
    supportsNojs: false,
    trigger: async (query) => {
      const pending = _pending.get(query);
      if (pending)
        await _waitUpTo(
          pending.catch(() => {}),
          TRIGGER_WAIT_MS,
        );
      return !!_correctionOf(query);
    },
    execute: (query, ctx) => {
      const entry = _correctionOf(query);
      if (!entry) return null;
      const Notice = entry.sure ? ShowingResults : DidYouMean;
      return <Notice corrected={entry.corrected} original={query} />;
    },
  },
  routes: [
    {
      method: "post",
      path: "/skip",
      rateLimit: false,
      doc: {
        summary: "spell-check.api.skip.summary",
        description: "spell-check.api.skip.description",
        body: {
          type: "object",
          properties: {
            q: { type: "string", description: "spell-check.api.skip.q" },
          },
          required: [],
        },
        bodyType: "json",
        response: "text",
      },
      handler: async (request) => {
        try {
          const body = await request.json();
          if (typeof body?.q === "string" && body.q) {
            _skipOnce.add(body.q);
            setTimeout(() => _skipOnce.delete(body.q), SKIP_MS);
          }
        } catch {
          console.warn(
            "[spell-check] the skip route got a body it could not read",
          );
        }
        return new Response(null, { status: 204 });
      },
    },
  ],
});
