import { Failed, Tiles } from "./tiles.client.jsx";

const WAITING = 5;

export default function Episodes({ part }, { state, api }) {
  const { seasons, show } = part;
  const season = state.season ?? seasons[0];
  const isFirst = season.number === seasons[0].number && part.tiles.length > 0;
  const tiles = isFirst ? part.tiles : state.tiles;

  const open = async (picked) => {
    Object.assign(state, {
      season: picked,
      tiles: undefined,
      hasFailed: false,
    });
    if (picked.number === seasons[0].number && part.tiles.length) return;
    const isStill = () => state.season.number === picked.number;
    try {
      const answer = await api("season", { show, season: picked.number });
      if (isStill()) state.tiles = answer.tiles;
    } catch {
      if (isStill()) state.hasFailed = true;
    }
  };

  return (
    <div class="screen-episodes">
      {seasons.length > 1 ? (
        <div class="screen-picks screen-seasons" role="group">
          {seasons.map((each) => (
            <button
              key={each.number}
              type="button"
              aria-pressed={String(each.number === season.number)}
              aria-label={each.name}
              onClick={() => open(each)}
            >
              {each.number === season.number ? each.name : each.number}
            </button>
          ))}
        </div>
      ) : null}
      {state.hasFailed ? (
        <Failed />
      ) : (
        <Tiles
          key={season.number}
          tiles={tiles}
          waiting={WAITING}
          label={season.name}
          shape="wide"
        />
      )}
    </div>
  );
}

export const mount = ({ part }, { state, api }) => {
  if (part.tiles.length) return;
  const [first] = part.seasons;
  api("season", { show: part.show, season: first.number })
    .then(({ tiles }) => {
      if (!state.season) state.tiles = tiles;
    })
    .catch(() => {
      state.hasFailed = true;
    });
};
