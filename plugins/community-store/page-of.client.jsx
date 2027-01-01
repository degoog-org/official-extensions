import { Button, Facts, Icon, Notice } from "degoog";
import { NOTHING, searchFor, writeAsked } from "./asked.client.js";
import { Avatar } from "./avatar.client.jsx";

const Written = ({ nodes }) =>
  nodes.map((node) => {
    if (typeof node === "string") return node;
    const [Tag, given, inside] = node;
    if (Tag === "img")
      return given.src ? <img loading="lazy" {...given} /> : null;
    if (!inside.length && !["br", "hr"].includes(Tag)) return null;
    const more =
      Tag === "a" && given.href
        ? { target: "_blank", rel: "noopener noreferrer" }
        : {};
    return (
      <Tag {...given} {...more}>
        {inside.length ? <Written nodes={inside} /> : null}
      </Tag>
    );
  });

const _factsOf = (item, { t, ago }) => [
  [t("facts.author"), item.by],
  [t("facts.version"), item.version],
  [t("facts.kind"), t(`kind.${item.kind}`)],
  [t("facts.added"), item.addedAt && ago(item.addedAt)],
  [t("facts.updated"), !item.isNew && ago(item.updatedAt)],
  [t("facts.needs"), item.needs && `degoog ${item.needs}`],
  [t("facts.keys"), item.keys.join(" + ")],
  [t("facts.brings"), item.brings.map(({ name }) => name).join(", ")],
  [
    t("facts.store"),
    <a
      class="shop-from"
      href={searchFor(writeAsked({ ...NOTHING, stores: [item.storeId] }))}
    >
      <Avatar name={item.storeName} image={item.storeImage} />
      {item.storeName}
    </a>,
  ],
  [t("facts.path"), item.path],
];

const Gallery = ({ item, shot = 0, onShot }, { t }) => {
  if (!item.shots.length) return null;
  const src = item.shots[shot] ?? item.shots[0];
  return (
    <div class="shop-gallery">
      <a href={src} target="_blank" rel="noopener noreferrer">
        <img src={src} alt={t("shotOf", { name: item.name })} />
      </a>
      {item.shots.length > 1 && onShot && (
        <div class="shop-strip">
          {item.shots.map((each, place) => (
            <button
              type="button"
              aria-pressed={String(each === src)}
              aria-label={t("shotNumber", { number: String(place + 1) })}
              onClick={() => onShot(place)}
            >
              <img loading="lazy" src={each} alt="" />
            </button>
          ))}
        </div>
      )}
      {!onShot &&
        item.shots
          .slice(1)
          .map((each) => <img loading="lazy" src={each} alt="" />)}
    </div>
  );
};

const Actions = ({ item, desk }, { t }) => {
  const status = desk?.statusOf(item);
  if (!status) return null;
  const { busy, installed, newer } = status;
  if (busy) return <Button busy>{t(`busy.${busy}`)}</Button>;
  return (
    <>
      {!installed && (
        <Button variant="primary" onClick={() => desk.run("install", item)}>
          {t("install")}
        </Button>
      )}
      {newer && (
        <Button variant="primary" onClick={() => desk.run("update", item)}>
          {t("update")}
        </Button>
      )}
      {installed && (
        <Button onClick={() => desk.run("remove", item)}>{t("remove")}</Button>
      )}
    </>
  );
};

export const PageOf = ({ item, readme, shot, onShot, desk }, ctx) => {
  const { t } = ctx;
  const failed = desk?.statusOf(item)?.failed;
  return (
    <div class="shop-page">
      <Gallery item={item} shot={shot} onShot={onShot} />
      <aside>
        <div class="shop-do">
          <Actions item={item} desk={desk} />
          {item.source && (
            <Button
              href={item.source}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="code" /> {t("source")}
            </Button>
          )}
        </div>
        {failed && <Notice variant="error">{failed}</Notice>}
        <Facts items={_factsOf(item, ctx)} />
      </aside>
      <div class="shop-readme">
        {readme ? <Written nodes={readme} /> : <p>{item.text}</p>}
      </div>
    </div>
  );
};

export const Missing = (_props, { t }) => <Notice>{t("gone")}</Notice>;
