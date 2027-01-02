import { Icon, Select } from "degoog";
import { NOTHING, slugOf, SORTS } from "./asked.client.js";
import { Avatar } from "./avatar.client.jsx";
import { asks, KIND_ICONS, typeName } from "./links.client.js";

const _stepped = (event) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  const row = event.currentTarget.parentElement;
  const tabs = [...row.children];
  const way = getComputedStyle(row).direction === "rtl" ? -step : step;
  const next = tabs.indexOf(event.currentTarget) + way;
  event.preventDefault();
  const tab = tabs.at(next % tabs.length);
  tab.focus();
  tab.click();
};

const Kinds = ({ data, on }, { t }) => {
  const { asked, counts, total } = data;
  return (
    <div class="filter-tabs" role="tablist" aria-label={t("kindsLabel")}>
      {[{ kind: "", count: total }, ...counts].map(({ kind, count }) => {
        const isOn = asked.kind === kind;
        return (
          <a
            key={kind}
            class="filter-tab"
            role="tab"
            aria-selected={String(isOn)}
            tabindex={on && !isOn ? "-1" : "0"}
            onKeyDown={on && _stepped}
            {...asks({ ...asked, kind, type: "" }, on)}
          >
            <Icon
              name={`fa-solid fa-${KIND_ICONS[kind] ?? "layer-group"} filter-tab-icon`}
            />
            <span>{t(kind ? `kinds.${kind}` : "all")}</span>
            <span class="filter-tab-count">{count}</span>
          </a>
        );
      })}
    </div>
  );
};

const _named = ({ name, by, hasTwin }, t) =>
  hasTwin && by ? t("typeBy", { type: name, name: by }) : name;

const StorePicker = ({ data, on, menu }, { t }) => {
  const { asked, stores } = data;
  const { isOpen, words } = menu;
  const picked = asked.stores.length;
  const only = stores.find(({ id }) => id === asked.stores[0]);
  const label =
    picked === 1 && only
      ? _named(only, t)
      : picked
        ? t("picked", { count: String(picked) })
        : t("anyStore");
  const shown = stores.filter((store) =>
    `${store.name}\n${store.by}\n${store.address}`
      .toLowerCase()
      .includes(words),
  );
  const toggle = (id) =>
    on.ask({
      ...asked,
      stores: asked.stores.includes(id)
        ? asked.stores.filter((each) => each !== id)
        : [...asked.stores, id],
    });
  return (
    <span
      class={`degoog-select-wrap filter-select store-repo-filter${picked ? " filter-select--set" : ""}`}
    >
      <button
        type="button"
        class="store-repo-filter-btn"
        aria-expanded={String(isOpen)}
        aria-label={`${t("storeLabel")}: ${label}`}
        onClick={menu.toggle}
      >
        {label}
      </button>
      <div
        class="degoog-dropdown store-repo-pop"
        role="group"
        aria-label={t("storeLabel")}
        hidden={!isOpen}
      >
        <div class="store-repo-pop-head">
          <Icon name="magnifying-glass" />
          <input
            class="degoog-input"
            type="text"
            autocomplete="off"
            placeholder={t("findStore")}
            aria-label={t("findStore")}
            value={words}
            onInput={(event) => menu.find(event.currentTarget.value)}
          />
        </div>
        <div class="store-repo-pop-list">
          {shown.map((store) => (
            <label key={store.id} class="degoog-checkbox-wrap store-repo-opt">
              <input
                type="checkbox"
                checked={asked.stores.includes(store.id)}
                onChange={() => toggle(store.id)}
              />
              <span class="degoog-checkbox">
                <Icon name="check" />
              </span>
              <Avatar name={store.name} image={store.image} />
              <span class="store-repo-opt-name">{_named(store, t)}</span>
              <span class="store-repo-opt-n">{store.found}</span>
            </label>
          ))}
          {!shown.length && (
            <p class="store-repo-pop-empty">{t("noStore", { words })}</p>
          )}
        </div>
        {picked > 0 && (
          <div class="store-repo-pop-foot">
            <span>{t("picked", { count: String(picked) })}</span>
            <button
              type="button"
              class="settings-linkish"
              onClick={() => on.ask({ ...asked, stores: [] })}
            >
              {t("clear")}
            </button>
          </div>
        )}
      </div>
    </span>
  );
};

const _isSet = (value) => `filter-select${value ? " filter-select--set" : ""}`;

const Selects = ({ data, on, menu }, { t }) => {
  const { asked, types = [] } = data;
  const change = (name) => (event) =>
    on.ask({ ...asked, [name]: event.currentTarget.value });
  return (
    <div class="filter-selects" id="shop-selects">
      {types.length > 1 && (
        <Select
          wrapClass={_isSet(asked.type)}
          aria-label={t("typeLabel")}
          value={asked.type}
          onChange={change("type")}
        >
          <option value="">{t("anyType")}</option>
          {types.map(({ type, count }) => (
            <option value={slugOf(type)}>
              {typeName(type, t)} ({count})
            </option>
          ))}
        </Select>
      )}
      <StorePicker data={data} on={on} menu={menu} />
      <Select
        wrapClass={_isSet(asked.sort)}
        aria-label={t("sortLabel")}
        value={asked.sort}
        onChange={change("sort")}
      >
        {SORTS.map((sort) => (
          <option value={sort}>{t(`sorts.${sort || "newest"}`)}</option>
        ))}
      </Select>
    </div>
  );
};

const Summary = ({ data, on }, { t }) => {
  const { asked, total, found = total } = data;
  const isFiltered = asked.words || asked.type || asked.stores.length > 0;
  if (!isFiltered) return null;
  return (
    <div class="filter-summary">
      <span class="filter-summary-text" role="status">
        {t(found === 1 ? "oneExtension" : "manyExtensions", {
          count: String(found),
        })}
      </span>
      <button
        type="button"
        class="settings-linkish"
        onClick={() => on.ask({ ...NOTHING, kind: asked.kind })}
      >
        {t("clear")}
      </button>
    </div>
  );
};

export const Filters = ({ data, on, menu }, { t }) => {
  if (!on) return <Kinds data={data} />;
  const { asked } = data;
  const active = [asked.type, asked.stores.length, asked.sort].filter(
    Boolean,
  ).length;
  return (
    <div class={`filter-bar${menu.hasFilters ? " filter-bar--open" : ""}`}>
      <div class="filter-bar-top">
        <label class="filter-search">
          <Icon name="magnifying-glass" />
          <input
            class="degoog-input"
            type="search"
            autocomplete="off"
            value={menu.typed ?? asked.words}
            placeholder={t("searchHint")}
            aria-label={t("searchLabel")}
            onInput={(event) => on.type(event.currentTarget.value)}
          />
        </label>
        <button
          type="button"
          class={`filter-toggle${active ? " filter-toggle--set" : ""}`}
          aria-expanded={String(Boolean(menu.hasFilters))}
          aria-controls="shop-selects"
          aria-label={t("filters")}
          onClick={menu.toggleFilters}
        >
          <Icon name="sliders" />
          <span>{t("filters")}</span>
          <span class="filter-toggle-n">{active || ""}</span>
        </button>
        <Selects data={data} on={on} menu={menu} />
      </div>
      <Kinds data={data} on={on} />
      <Summary data={data} on={on} />
    </div>
  );
};
