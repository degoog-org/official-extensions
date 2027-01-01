import { Card, Grid } from "degoog";
import { mixed } from "./mixed.client.js";

const WIDE = "(min-width: 768px)";
const AT_ONCE = 4;
const WAITING = 6;

const Article = ({ item }, { ago }) => (
  <Card
    image={item.thumbnail}
    favicon={item.favicon}
    above={[item.source, ago(item.pubDate)].filter(Boolean).join(" · ")}
    title={item.title}
    href={item.url}
  />
);

export default function Feed({ onDesktop }, { state, t }) {
  if (state.items?.length === 0) return null;
  return (
    <Grid
      scroll="desktop"
      waiting={WAITING}
      label={t("latest")}
      class={onDesktop ? "" : "only-phone"}
    >
      {state.items?.map((item) => (
        <Article key={item.id} item={item} />
      ))}
    </Grid>
  );
}

export async function mount({ feeds, onDesktop }, { state, api }) {
  if (!onDesktop && matchMedia(WIDE).matches) {
    state.items = [];
    return;
  }
  const waiting = Array(feeds).keys();
  const showNext = async () => {
    for (const feed of waiting) {
      const { results } = await api("feed", { feed });
      const own = results.map((item, place) => ({
        ...item,
        id: `${feed}-${place}`,
      }));
      if (own.length) state.items = mixed([...(state.items ?? []), ...own]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, showNext));
  state.items ??= [];
}
