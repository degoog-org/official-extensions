import { Button, Card } from "degoog";

const _searchedFor = (query, t) => {
  if (!query) return t("script.searchedWithImage");
  const [before, after = ""] = t("script.searchedFor").split("{query}");
  return (
    <>
      {before}
      <code class="image-search-strip-query">{query}</code>
      {after}
    </>
  );
};

const _barClass = (pct) =>
  pct === null
    ? "image-search-strip-bar image-search-strip-bar-busy"
    : "image-search-strip-bar";

const Strip = ({ image, words, onToggle }, { state, t }) => (
  <Card class="image-search-strip">
    <img class="image-search-strip-thumb" src={image} alt="" />
    <div class="image-search-strip-body">
      <div>
        {_searchedFor(state.query, t)}
        {words ? ` · ${t("script.yourWords", { text: words })}` : ""}
      </div>
      <div class="image-search-strip-status">{state.status}</div>
      <div
        class={`degoog-progress ${_barClass(state.bar)}`}
        hidden={state.bar === false}
      >
        <span
          class="degoog-progress-fill image-search-strip-fill"
          style={typeof state.bar === "number" ? `width: ${state.bar}%` : ""}
        />
      </div>
    </div>
    <Button
      class="image-search-strip-toggle"
      hidden={!state.toggle}
      onClick={onToggle}
    >
      {state.toggle}
    </Button>
  </Card>
);

export default Strip;

export const openStrip = (show, place, { image, words, query, onToggle }) => {
  const shown = show(
    <Strip image={image} words={words} onToggle={onToggle} />,
    place,
  );
  const set = (name) => (value) => {
    shown.state[name] = value;
  };
  const strip = {
    el: shown.el,
    remove: shown.remove,
    query: set("query"),
    status: set("status"),
    bar: set("bar"),
    toggle: set("toggle"),
  };
  strip.query(query);
  return strip;
};
