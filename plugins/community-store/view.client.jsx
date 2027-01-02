import { Button, Notice } from "degoog";
import { NOTHING } from "./asked.client.js";
import { Avatar } from "./avatar.client.jsx";
import { ItemCard } from "./card.client.jsx";
import { Filters } from "./filters.client.jsx";
import { asks } from "./links.client.js";

const Head = ({ title, count, more, children }) => (
  <div class="store-group-head">
    <h3 class="store-group-title">{title}</h3>
    {count && <span class="store-group-count">{count}</span>}
    {more && (
      <a class="store-group-more" {...more}>
        {children}
      </a>
    )}
  </div>
);

const Cards = ({ items, ...rest }) =>
  items.map((item) => <ItemCard key={item.id} item={item} {...rest} />);

const News = ({ news, on, desk }, { t }) => (
  <section class="store-group">
    <Head
      title={t("newsTitle")}
      more={asks({ ...NOTHING, sort: "updated" }, on)}
    >
      {t("showAll")}
    </Head>
    <div class="store-grid shop-row">
      <Cards items={news} on={on} desk={desk} />
    </div>
  </section>
);

const Group = ({ group, asked, on, desk }, { t }) => {
  const { kind, count, items } = group;
  return (
    <section class="store-group">
      <Head
        title={t(`kinds.${kind}`)}
        count={count}
        more={items.length < count && asks({ ...asked, kind }, on)}
      >
        {t("showAllOf", { count: String(count) })}
      </Head>
      <div
        class={`store-grid shop-row${items.length < count ? " shop-row--more" : ""}`}
      >
        <Cards items={items} on={on} desk={desk} />
      </div>
    </section>
  );
};

const StoreHead = ({ store }, { t }) => (
  <header class="shop-store">
    <Avatar name={store.name} image={store.image} />
    <div>
      <h3 class="store-group-title">{store.name}</h3>
      {store.text && <p>{store.text}</p>}
      <small>
        {store.by && `${t("by", { name: store.by })}, `}
        <a href={store.url} target="_blank" rel="noopener noreferrer">
          {store.address}
        </a>
      </small>
    </div>
  </header>
);

const List = ({ data, on, desk }, { t }) => (
  <section class="store-group">
    <Head
      title={t(data.asked.kind ? `kinds.${data.asked.kind}` : "all")}
      count={data.found}
    />
    <div class="store-grid">
      <Cards items={data.list} on={on} desk={desk} sort={data.asked.sort} />
    </div>
    {on && data.hasMore && (
      <Button class="shop-more" onClick={on.more}>
        {t("more")}
      </Button>
    )}
  </section>
);

const Nothing = ({ words }, { t }) => (
  <Notice>{words ? t("noneFor", { words }) : t("none")}</Notice>
);

export const View = ({ data, on, desk, menu }) => {
  const { asked, groups, news = [], stores } = data;
  const only =
    asked.stores.length === 1 &&
    stores.find(({ id }) => id === asked.stores[0]);
  const isEmpty = groups ? !groups.length : !data.list.length;
  return (
    <div class="store shop">
      <Filters data={data} on={on} menu={menu} />
      <div class="store-results">
        {only && <StoreHead store={only} />}
        {news.length > 0 && <News news={news} on={on} desk={desk} />}
        {isEmpty && <Nothing words={asked.words} />}
        {groups?.map((group) => (
          <Group
            key={group.kind}
            group={group}
            asked={asked}
            on={on}
            desk={desk}
          />
        ))}
        {!groups && !isEmpty && <List data={data} on={on} desk={desk} />}
      </div>
    </div>
  );
};
