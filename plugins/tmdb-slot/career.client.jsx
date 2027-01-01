import { stepCells, whenSeen } from "./tiles.client.jsx";

const LABEL_EVERY = 5;

export default function Career({ part }, { state }) {
  const { works, from, to, label } = part;
  const picked = works[state.picked ?? 0];
  const years = Array.from({ length: to - from + 1 }, (_each, i) => from + i);
  const stacks = years.map((year) =>
    works
      .map((work, i) => ({ ...work, i }))
      .filter((work) => work.year === year),
  );
  const highest = Math.max(...stacks.map((stack) => stack.length));
  const pick = (event) => {
    const cell = event.target.closest("[data-cell]")?.dataset.cell;
    if (cell) state.picked = Number(cell);
  };

  return (
    <div class="screen-map">
      <div
        class="screen-career degoog-scrollbar"
        style={`--columns: ${years.length}; --rows: ${highest}`}
        role="group"
        aria-label={label}
        onPointerOver={pick}
        onFocusIn={pick}
        onKeyDown={stepCells}
      >
        <div class="screen-skyline">
          {years.map((year, i) => (
            <div key={year} class="screen-year">
              {stacks[i].toReversed().map((work) => (
                <a
                  key={work.open}
                  href={work.href}
                  target="_blank"
                  rel="noopener"
                  data-open={work.open}
                  data-cell={work.i}
                  aria-label={`${work.name}, ${work.year}`}
                  tabindex={work.i === (state.picked ?? 0) ? "0" : "-1"}
                >
                  <img loading="lazy" src={work.image} alt="" />
                </a>
              ))}
              <small>
                {year % LABEL_EVERY === 0 || years.length < 8 ? year : ""}
              </small>
            </div>
          ))}
        </div>
      </div>
      <p class="screen-told">
        <b>{picked.name}</b>{" "}
        {[picked.year, picked.role].filter(Boolean).join(", ")}
      </p>
    </div>
  );
}

export const mount = (_props, { el }) => {
  const list = el.querySelector(".screen-career");
  return whenSeen(el.querySelector(".screen-map"), () => {
    const picked = list
      .querySelector('[data-cell="0"]')
      .getBoundingClientRect();
    const all = list.getBoundingClientRect();
    list.scrollLeft += picked.x + picked.width / 2 - all.x - all.width / 2;
  });
};
