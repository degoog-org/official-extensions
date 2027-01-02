import { Loading } from "degoog";
import { Failed, stepCells, whenSeen, words } from "./tiles.client.jsx";

const SITE = "https://www.themoviedb.org";
const MANY_ROWS = 12;
const LABEL_EVERY = 5;
const FAINTEST = 0.1;

const _sorted = (values) => values.toSorted((a, b) => a - b);

const _bestOf = (episodes) => {
  const votes = _sorted(episodes.map((each) => each.votes));
  const enough = votes[Math.floor(votes.length / 2)] / 2;
  return episodes
    .filter((each) => each.votes >= enough)
    .toSorted((a, b) => b.score - a.score)[0];
};

const _shades = (episodes) => {
  const scores = _sorted(episodes.map((each) => each.score));
  const low = scores[Math.floor(scores.length / 20)];
  const range = scores.at(-1) - low || 1;
  return (score) =>
    score ? Math.max(FAINTEST, (score - low) / range).toFixed(2) : 0;
};

export default function Ratings({ show }, { state, t }) {
  const say = words(t);
  const { seasons, hasFailed } = state;
  if (hasFailed) return <Failed />;
  if (!seasons)
    return (
      <div class="screen-map">
        <Loading />
      </div>
    );

  const all = seasons.flatMap((season) =>
    season.episodes.map((each) => ({ ...each, season })),
  );
  const rated = all.filter((each) => each.score);
  const picked = state.picked ?? _bestOf(rated) ?? all[0];
  const shadeOf = _shades(rated.length ? rated : all);
  const columns = Math.max(...seasons.map((season) => season.episodes.length));
  const isPicked = (season, each) =>
    season.number === picked.season.number && each.number === picked.number;
  const pick = (event) => {
    const { cell } = event.target.dataset;
    if (cell) state.picked = all[Number(cell)];
  };

  let index = 0;
  return (
    <div class="screen-map">
      <div
        class="screen-ratings degoog-scrollbar"
        style={`--columns: ${columns}; --rows: ${seasons.length}`}
        role="group"
        aria-label={say("bestEpisodes")}
        onPointerOver={pick}
        onFocusIn={pick}
        onClick={pick}
        onKeyDown={stepCells}
      >
        {seasons.map((season, row) => (
          <div key={season.number} class="screen-season">
            <span aria-hidden="true">
              {seasons.length <= MANY_ROWS ||
              row === 0 ||
              season.number % LABEL_EVERY === 0
                ? season.number
                : ""}
            </span>
            {season.episodes.map((each) => (
              <button
                key={each.number}
                type="button"
                data-cell={index++}
                aria-pressed={String(isPicked(season, each))}
                aria-label={`${season.name}, ${each.number}. ${each.name} ${each.rated}`}
                tabindex={isPicked(season, each) ? "0" : "-1"}
                style={`--shade: ${shadeOf(each.score)}`}
              />
            ))}
          </div>
        ))}
      </div>
      <p class="screen-told">
        <a
          href={`${SITE}/tv/${show}/season/${picked.season.number}/episode/${picked.number}`}
          target="_blank"
          rel="noopener"
        >
          {picked.name}
        </a>{" "}
        {say(picked.rated ? "ratedEpisode" : "episode", {
          season: picked.season.name,
          episode: String(picked.number),
          score: picked.rated,
        })}
      </p>
    </div>
  );
}

export const mount = ({ show }, { state, api, el }) => {
  const load = () =>
    api("ratings", { show })
      .then(({ seasons }) => {
        if (seasons.length) state.seasons = seasons;
        else state.hasFailed = true;
      })
      .catch(() => {
        state.hasFailed = true;
      });
  return whenSeen(el.querySelector(".screen-map"), load);
};
