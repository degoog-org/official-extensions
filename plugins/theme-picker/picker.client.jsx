import { Badge, Button, Card, Dialog, Grid, Icon } from "degoog";

const IN_USE = "[aria-current] button";

const Name = ({ theme }, { t }) => (
  <>
    {theme.name} {theme.isActive && <Badge>{t("script.active")}</Badge>}{" "}
    {theme.isDefault && <Badge>{t("script.default")}</Badge>}
  </>
);

const Theme = ({ theme, onClick }) => (
  <Card
    image={
      theme.thumbnail || <b class="initial">{theme.name.trim().slice(0, 1)}</b>
    }
    title={<Name theme={theme} />}
    aria-current={theme.isActive ? "true" : null}
    onClick={onClick}
  >
    {theme.description && <p class="about">{theme.description}</p>}
  </Card>
);

const Opener = ({ label, onClick }, { t }) =>
  label ? (
    <Button aria-haspopup="dialog" onClick={onClick}>
      {label}
    </Button>
  ) : (
    <Button
      variant="icon"
      title={t("script.title")}
      aria-label={t("script.title")}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      <Icon name="palette" hidden />
    </Button>
  );

const _themes = async () => {
  try {
    return await window.degoog.themes.list();
  } catch (err) {
    console.warn("[theme-picker] could not load the themes", err);
    return null;
  }
};

export default function Picker({ label }, { el, state, t }) {
  const open = async () => {
    state.themes = await _themes();
    state.open = true;
    requestAnimationFrame(() => el.querySelector(IN_USE)?.focus());
  };
  const close = () => {
    state.open = false;
  };
  const use = (theme) =>
    theme.isActive ? close() : window.degoog.themes.set(theme.id);

  return (
    <>
      <Opener label={label} onClick={open} />
      <Dialog
        class="picker"
        open={state.open}
        title={t("script.title")}
        onClose={close}
      >
        {state.themes === null && <p>{t("script.failed")}</p>}
        {state.themes && (
          <>
            <p>{t("script.hint")}</p>
            <Grid columns={3} min="15rem">
              {state.themes.map((theme) => (
                <Theme theme={theme} onClick={() => use(theme)} />
              ))}
            </Grid>
          </>
        )}
      </Dialog>
    </>
  );
}
