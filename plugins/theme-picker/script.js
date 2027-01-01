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
const LAUNCHER_ID = "theme-picker-launcher";
const TITLE_ID = "theme-picker-title";
const SETTINGS_LINKS = ["nav-settings-top", "nav-settings-results"];
const GEAR_ONLY_CLASSES = ["settings-gear", "degoog-icon-btn--results-gear"];
const _t = (key) => t(`theme-picker-command.script.${key}`);

let _dialog = null;

const _el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

const _icon = (cls) => {
  const icon = _el("i", cls);
  icon.setAttribute("aria-hidden", "true");
  return icon;
};

const _iconButton = (cls, label, icon) => {
  const button = _el("button", cls);
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(_icon(icon));
  return button;
};

const _placeholder = (name) => _el("span", "theme-picker-initial", name.trim().slice(0, 1).toUpperCase());

const _preview = (theme) => {
  const frame = _el("span", "theme-picker-preview");
  if (!theme.thumbnail) {
    frame.append(_placeholder(theme.name));
    return frame;
  }
  const image = _el("img");
  image.src = theme.thumbnail;
  image.alt = "";
  image.loading = "lazy";
  image.addEventListener("error", () => image.replaceWith(_placeholder(theme.name)));
  frame.append(image);
  return frame;
};

const _badges = (theme) => {
  const row = _el("span", "theme-picker-badges");
  if (theme.isActive) row.append(_el("span", "degoog-badge", _t("active")));
  if (theme.isDefault) row.append(_el("span", "degoog-badge", _t("default")));
  return row;
};

async function _pick(theme) {
  if (theme.isActive) {
    _dialog.close();
    return;
  }
  _dialog.querySelectorAll(".theme-picker-card").forEach((card) => {
    card.disabled = true;
  });
  await window.degoog.themes.set(theme.id);
}

const _card = (theme) => {
  const card = _el("button", "theme-picker-card");
  card.type = "button";
  card.setAttribute("aria-pressed", String(theme.isActive));
  const head = _el("span", "theme-picker-head");
  head.append(_el("span", "theme-picker-name", theme.name), _badges(theme));
  card.append(_preview(theme), head);
  if (theme.description) card.append(_el("span", "theme-picker-desc", theme.description));
  card.addEventListener("click", () => _pick(theme));
  return card;
};

const _buildDialog = () => {
  const dialog = _el("dialog", "ext-modal theme-picker");
  dialog.setAttribute("aria-labelledby", TITLE_ID);
  const header = _el("div", "ext-modal-header");
  const title = _el("h2", "ext-modal-title", _t("title"));
  title.id = TITLE_ID;
  const close = _iconButton("ext-modal-close degoog-icon-btn", _t("close"), "fa-solid fa-xmark");
  close.addEventListener("click", () => dialog.close());
  header.append(title, close);
  const content = _el("div");
  content.append(_el("p", "theme-picker-hint", _t("hint")), _el("div", "theme-picker-grid"));
  const body = _el("div", "ext-modal-body");
  body.append(content);
  dialog.append(header, body);
  dialog.addEventListener("mousedown", (e) => {
    if (e.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  return dialog;
};

async function _open() {
  _dialog ??= _buildDialog();
  if (!_dialog.open) _dialog.showModal();
  const grid = _dialog.querySelector(".theme-picker-grid");
  try {
    const themes = await window.degoog.themes.list();
    grid.replaceChildren(...themes.map(_card));
    grid.querySelector('[aria-pressed="true"]')?.focus();
  } catch (err) {
    console.warn("[theme-picker] could not load the themes", err);
    grid.replaceChildren(_el("p", "theme-picker-hint", _t("failed")));
  }
}

const _launcherClasses = (settingsLink) =>
  [...settingsLink.classList].filter((name) => !GEAR_ONLY_CLASSES.includes(name)).join(" ");

const _launcherIcon = (settingsLink) =>
  settingsLink.querySelector("i.fa-gear")?.className.replace("fa-gear", "fa-palette").replace("fa-spin", "") ??
  "fa-solid fa-palette fa-xl";

const _hostFor = (settingsLink) => {
  if (settingsLink.parentElement.id !== "results-header") return settingsLink.parentElement;
  const wrapper = _el("div", "theme-picker-wrapper");
  settingsLink.before(wrapper);
  wrapper.append(settingsLink);
  return wrapper;
};

function _mount() {
  if (!window.degoog?.themes || document.getElementById(LAUNCHER_ID)) return;
  const settingsLink = SETTINGS_LINKS.map((id) => document.getElementById(id)).find(Boolean);
  if (!settingsLink) return;
  const button = _iconButton(
    `${_launcherClasses(settingsLink)} theme-picker-launcher`,
    _t("title"),
    _launcherIcon(settingsLink),
  );
  button.id = LAUNCHER_ID;
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", _open);
  _hostFor(settingsLink).insertBefore(button, settingsLink);
}

document.addEventListener("click", (e) => {
  if (e.target instanceof Element && e.target.closest("[data-theme-picker-open]")) _open();
});

_mount();
new MutationObserver(_mount).observe(document.documentElement, { childList: true, subtree: true });
