import { Card, Grid } from "degoog";
import { NOTHING, searchFor, writeAsked } from "./asked.client.js";

const WAITING = 6;

export default function Home({ search }, { state, t, ago }) {
  if (state.news?.length === 0) return null;
  const all = searchFor(writeAsked({ ...NOTHING, sort: "updated" }));
  return (
    <section class="shop-home">
      <div class="shop-home-head">
        <h2>{t("homeTitle")}</h2>
        <a href={`${search}${all}`}>{t("showAll")}</a>
      </div>
      <Grid scroll waiting={WAITING} label={t("homeTitle")}>
        {state.news?.map((item) => (
          <Card
            key={item.id}
            image={item.picture}
            pattern={item.id}
            above={t(item.isNew ? "addedAgo" : "updatedAgo", {
              when: ago(item.updatedAt),
            })}
            title={item.name}
            href={`${search}${searchFor(item.id)}`}
          />
        ))}
      </Grid>
    </section>
  );
}

export async function mount(_props, { state, api }) {
  state.news = await api("news").catch(() => []);
}
