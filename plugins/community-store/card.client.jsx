import { Icon } from "degoog";
import { Avatar } from "./avatar.client.jsx";
import { KIND_ICONS, opens, typeName } from "./links.client.js";

const GONE = "this.hidden = true";
const FIT =
  "const r = this.naturalWidth / this.naturalHeight; this.dataset.fit = this.naturalWidth < 400 || (r > 0.8 && r < 1.15 && this.naturalWidth < 900) ? 'whole' : 'fill'";

const Keys = ({ keys }) => (
  <span class="store-keys">
    {keys.map((key, place) => (
      <>
        {place > 0 && <span class="store-keycap-plus">+</span>}
        <kbd class="store-keycap">{key}</kbd>
      </>
    ))}
  </span>
);

const Action = ({ icon, name, label, isDanger, onClick }) => (
  <button
    type="button"
    class={`store-icon-btn store-icon-btn--${isDanger ? "danger" : "go"}`}
    data-tooltip={name}
    data-tooltip-end=""
    aria-label={label}
    onClick={onClick}
  >
    <Icon name={icon} />
  </button>
);

const Actions = ({ item, desk }, { t }) => {
  const status = desk?.statusOf(item);
  if (!status) return null;
  const named = { name: item.name };
  return (
    <span class="store-actions">
      {status.busy ? (
        <span class="store-state" role="status">
          {t(`busy.${status.busy}`)}
        </span>
      ) : (
        <>
          {!status.installed && (
            <Action
              icon="download"
              name={t("install")}
              label={t("installNamed", named)}
              onClick={() => desk.run("install", item)}
            />
          )}
          {status.newer && (
            <Action
              icon="arrow-up"
              name={t("update")}
              label={t("updateNamed", named)}
              onClick={() => desk.run("update", item)}
            />
          )}
          {status.installed && (
            <Action
              isDanger
              icon="trash-can"
              name={t("remove")}
              label={t("removeNamed", named)}
              onClick={() => desk.run("remove", item)}
            />
          )}
        </>
      )}
    </span>
  );
};

const _metaOf = (item, t) => {
  const type = item.types[0] && typeName(item.types[0], t);
  if (type && item.by) return t("typeBy", { type, name: item.by });
  return type || (item.by && t("by", { name: item.by }));
};

const _when = (item, sort) =>
  sort === "added" || (sort !== "updated" && item.isNew)
    ? ["addedAgo", item.addedAt]
    : ["updatedAgo", item.updatedAt];

export const ItemCard = ({ item, on, desk, sort }, { t, ago }) => {
  const status = desk?.statusOf(item);
  const [words, when] = _when(item, sort);
  const meta = _metaOf(item, t);
  return (
    <article class="store-card">
      <div class="store-thumb" aria-hidden="true">
        {item.keys.length ? (
          <Keys keys={item.keys} />
        ) : (
          <Icon name={KIND_ICONS[item.kind]} />
        )}
        {item.picture && (
          <img
            loading="lazy"
            src={item.picture}
            alt=""
            onload={FIT}
            onerror={GONE}
          />
        )}
      </div>
      <div class="store-card-text">
        <h4 class="store-card-name">
          <a class="shop-open" {...opens(item, on)}>
            {item.name}
          </a>
        </h4>
        {meta && <p class="store-card-meta">{meta}</p>}
        {item.text && <p class="store-card-desc">{item.text}</p>}
        {status?.failed && (
          <p class="store-note store-danger" role="alert">
            {status.failed}
          </p>
        )}
      </div>
      <div class="store-card-foot">
        <div class="shop-from">
          <Avatar name={item.storeName} image={item.storeImage} />
          <div class="store-card-source">
            <span class="store-card-repo">{item.storeName}</span>
            {when && (
              <time datetime={when}>{t(words, { when: ago(when) })}</time>
            )}
          </div>
        </div>
        <Actions item={item} desk={desk} />
      </div>
    </article>
  );
};
