/**
 * @fccview here - this file is deprecated, please don't maintain it.
 * Sorry for the mess, but I really wanted to make the extension system neater
 * whilst making sure nothing broke for anyone using the old one
 * so this is only here for old degoog versions and old themes.
 *
 * The one you want is page.client.jsx
 *
 * We plan on removing the old extension system in March 2027, this file goes with it.
 */
const BASE = window.__DEGOOG_BASE_URL__ ?? "";
const GO_PATH = `${BASE}/api/plugin/${__PLUGIN_ID__}/go`;
const POST_QUERY_KEY = "degoog-post-query";

const redirectIfDoubleBang = (raw) => {
  const q = typeof raw === "string" ? raw.trim() : "";
  if (!q.startsWith("!!")) return false;
  window.location.replace(`${GO_PATH}?q=${encodeURIComponent(q)}`);
  return true;
};

try {
  let q = new URLSearchParams(window.location.search).get("q");
  if (!q) q = sessionStorage.getItem(POST_QUERY_KEY);
  if (q && q.trim().startsWith("!!")) {
    sessionStorage.removeItem(POST_QUERY_KEY);
    window.location.replace(`${GO_PATH}?q=${encodeURIComponent(q.trim())}`);
  }
} catch (e) { console.error(e); }

document.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Enter") return;
    const el = e.target;
    if (!(el instanceof HTMLInputElement)) return;
    if (el.id !== "search-input" && el.id !== "results-search-input") return;
    if (redirectIfDoubleBang(el.value)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);

document.addEventListener(
  "click",
  (e) => {
    const btn = e.target?.closest?.("#results-search-btn");
    if (!btn) return;
    const input = document.getElementById("results-search-input");
    if (!(input instanceof HTMLInputElement)) return;
    if (redirectIfDoubleBang(input.value)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);

document.addEventListener(
  "submit",
  (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id !== "search-form-home") return;
    const input = document.getElementById("search-input");
    if (!(input instanceof HTMLInputElement)) return;
    if (redirectIfDoubleBang(input.value)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
