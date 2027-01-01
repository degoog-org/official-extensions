import { Button, Card, Grid, Icon } from "degoog";

const WIDE = "(min-width: 768px)";
const COUNT = 100;
const WAITING = 6;

const _mixed = (items) => {
  const bySource = new Map();
  for (const item of items)
    bySource.set(item.source, [...(bySource.get(item.source) ?? []), item]);
  const turns = [...bySource.values()].flatMap((own) =>
    own.map((item, turn) => ({ item, turn })),
  );
  return turns.sort((a, b) => a.turn - b.turn).map(({ item }) => item);
};

const Article = ({ item, canMark }, { state, post, t, ago }) => {
  const read = async () => {
    await post("mark-read", { id: item.id });
    state.items = state.items.filter(({ id }) => id !== item.id);
  };
  return (
    <Card
      class="article"
      image={item.thumbnail}
      favicon={item.favicon}
      above={[item.source, ago(item.pubDate)].filter(Boolean).join(" · ")}
      title={item.title}
      href={item.url}
    >
      {canMark && (
        <Button
          class="read"
          title={t("markRead")}
          aria-label={t("markRead")}
          onClick={read}
        >
          <Icon name="check" />
        </Button>
      )}
    </Card>
  );
};

export default function Feed({ onDesktop, unreadOnly }, { state, t }) {
  if (state.items?.length === 0) return null;
  return (
    <Grid
      scroll="desktop"
      waiting={WAITING}
      label={t("latest")}
      class={onDesktop ? "" : "only-phone"}
    >
      {state.items?.map((item) => (
        <Article key={item.id} item={item} canMark={unreadOnly} />
      ))}
    </Grid>
  );
}

export async function mount({ onDesktop }, { state, api }) {
  if (!onDesktop && matchMedia(WIDE).matches) {
    state.items = [];
    return;
  }
  const { results } = await api("feed", { perPage: COUNT });
  state.items = _mixed(results);
}
