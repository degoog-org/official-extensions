import { Card, Icon, List } from "degoog";

const Bang = ({ shortcut, name, example, phrases }, { t }) => (
  <>
    <div><code>!{shortcut}</code> <strong>{name}</strong></div>
    <small>{example}</small>
    {phrases ? <div><small>{t("phrases", { phrases })}</small></div> : null}
  </>
);

const _has = (typed) => (bang) => Object.values(bang).join(" ").toLowerCase().includes(typed);

export default ({ bangs }, { state, t }) => {
  const [before, after] = t("hint").split("{bang}");
  const look = ({ target }) => {
    state.typed = target.value.toLowerCase().trim();
  };
  return (
    <>
      <div class="help-search-wrap degoog-search-bar degoog-search-bar--square-advanced">
        <Icon name="fa-solid fa-magnifying-glass search-icon" />
        <input type="text" class="search-input" placeholder={t("search")} aria-label={t("search")} onInput={look} />
      </div>
      <p>{before}<code>{t("bang")}</code>{after}</p>
      <Card>
        <List items={bangs.filter(_has(state.typed ?? "")).map((bang) => <Bang {...bang} />)} />
      </Card>
    </>
  );
};
