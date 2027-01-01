import { Card } from "degoog";
import { mixed } from "./mixed.client.js";

const WIDE = "(min-width: 768px)";
const AT_ONCE = 4;
const WAITING = 6;

const _hide = ({ target }) => {
  target.hidden = true;
};

const SiteIcon = ({ src }) => <img class="site-icon" src={src} alt="" loading="lazy" onError={_hide} />;

const Article = ({ item }, { ago }) => (
  <Card
    class="article"
    image={item.thumbnail || (item.favicon && <SiteIcon src={item.favicon} />)}
    href={item.url}
    title={item.title}
  >
    <small>{[item.source, ago(item.pubDate)].filter(Boolean).join(" · ")}</small>
  </Card>
);

const Waiting = () => (
  <Card class="article waiting" image={null} aria-hidden="true">
    <small />
    <span />
  </Card>
);

export default function Feed({ onDesktop }, { state }) {
  if (state.items?.length === 0) return null;
  return (
    <div class={onDesktop ? "feed" : "feed only-phone"}>
      {state.items
        ? state.items.map((item) => <Article key={item.id} item={item} />)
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

export async function mount({ feeds, onDesktop }, { el, state, api, signal }) {
  if (!onDesktop && matchMedia(WIDE).matches) {
    state.items = [];
    return;
  }
  el.addEventListener("wheel", _scrollSideways, { passive: false, signal });
  const waiting = Array(feeds).keys();
  const showNext = async () => {
    for (const feed of waiting) {
      const { results } = await api("feed", { feed });
      const own = results.map((item, place) => ({ ...item, id: `${feed}-${place}` }));
      if (own.length) state.items = mixed([...(state.items ?? []), ...own]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, showNext));
  state.items ??= [];
}
