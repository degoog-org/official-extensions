import { Button, Card, Icon } from "degoog";

const WIDE = "(min-width: 768px)";
const COUNT = 100;
const WAITING = 6;

const _hide = ({ target }) => {
  target.hidden = true;
};

const _mixed = (items) => {
  const bySource = new Map();
  for (const item of items) bySource.set(item.source, [...(bySource.get(item.source) ?? []), item]);
  const turns = [...bySource.values()].flatMap((own) => own.map((item, turn) => ({ item, turn })));
  return turns.sort((a, b) => a.turn - b.turn).map(({ item }) => item);
};

const SiteIcon = ({ src }) => <img class="site-icon" src={src} alt="" loading="lazy" onError={_hide} />;

const Article = ({ item, canMark }, { state, post, t, ago }) => {
  const read = async () => {
    await post("mark-read", { id: item.id });
    state.items = state.items.filter(({ id }) => id !== item.id);
  };
  return (
    <Card
      class="article"
      image={item.thumbnail || (item.favicon && <SiteIcon src={item.favicon} />)}
      href={item.url}
      title={item.title}
    >
      <small>{[item.source, ago(item.pubDate)].filter(Boolean).join(" · ")}</small>
      {canMark && (
        <Button class="read" title={t("markRead")} aria-label={t("markRead")} onClick={read}>
          <Icon name="check" />
        </Button>
      )}
    </Card>
  );
};

const Waiting = () => (
  <Card class="article waiting" image={null} aria-hidden="true">
    <small />
    <span />
  </Card>
);

export default function Feed({ onDesktop, unreadOnly }, { state }) {
  if (state.items?.length === 0) return null;
  return (
    <div class={onDesktop ? "feed" : "feed only-phone"}>
      {state.items
        ? state.items.map((item) => <Article key={item.id} item={item} canMark={unreadOnly} />)
        : Array.from({ length: WAITING }, () => <Waiting />)}
    </div>
  );
}

function _scrollSideways(event) {
  const row = event.target.closest(".feed");
  if (!row || event.ctrlKey || event.deltaX) return;
  const before = row.scrollLeft;
  row.scrollLeft += event.deltaY;
  if (row.scrollLeft !== before) event.preventDefault();
}

export async function mount({ onDesktop }, { el, state, api, signal }) {
  if (!onDesktop && matchMedia(WIDE).matches) {
    state.items = [];
    return;
  }
  el.addEventListener("wheel", _scrollSideways, { passive: false, signal });
  const { results } = await api("feed", { perPage: COUNT });
  state.items = _mixed(results);
}
