import { Button, Card, Checkbox, Notice, Select } from "degoog";
import { Widgets } from "./widgets.client.jsx";

const PHONE = "(max-width: 767px)";
const LEAST_SECONDS = 30;

const _load = async ({ routeUrl, signal, state }, isForced = false) => {
  const response = await fetch(routeUrl(isForced ? "cards?force=1" : "cards"), {
    signal,
  });
  if (response.status === 401) {
    state.isGone = true;
    return;
  }
  state.data = await response.json();
};

const _whileBusy = async (state, work) => {
  state.isBusy = true;
  try {
    await work();
  } catch (err) {
    console.warn("[dynacat] that did not work", err);
  } finally {
    state.isBusy = false;
  }
};

const _choose = (ctx, page) =>
  _whileBusy(ctx.state, async () => {
    await ctx.post("page", { page });
    ctx.state.draft = null;
    await _load(ctx, true);
  });

const _save = (ctx) =>
  _whileBusy(ctx.state, async () => {
    const { data, draft } = ctx.state;
    const cards = draft.map(({ key, visible, span }) => ({
      key,
      visible,
      span,
    }));
    await ctx.post("layout", { page: data.page, cards });
    await _load(ctx);
    ctx.state.draft = null;
  });

const _move = (state, from, to) => {
  const moved = [...state.draft];
  moved.splice(to, 0, ...moved.splice(from, 1));
  state.draft = moved;
};

const _change = (state, key, changes) => {
  state.draft = state.draft.map((card) =>
    card.key === key ? { ...card, ...changes } : card,
  );
};

const Picker = ({ draft, isBusy }, ctx) => {
  const { state, t } = ctx;
  return (
    <Card class="dynacat-picker" title={t("board.pickerTitle")}>
      <small>{t("board.pickerHint")}</small>
      <ul class="dynacat-list">
        {draft.map((card, index) => (
          <li
            key={card.key}
            class={
              card.visible ? "dynacat-pick" : "dynacat-pick dynacat-pick--off"
            }
          >
            <Checkbox
              checked={card.visible}
              label={card.title}
              hint={
                card.body.kind === "error"
                  ? `${card.type} · ${t("board.error")}`
                  : card.type
              }
              onChange={(event) =>
                _change(state, card.key, { visible: event.target.checked })
              }
            />
            <span class="dynacat-tools">
              <Button
                title={t("board.width")}
                onClick={() =>
                  _change(state, card.key, { span: card.span === 2 ? 1 : 2 })
                }
              >
                {card.span === 2 ? "2x" : "1x"}
              </Button>
              <Button
                title={t("board.up")}
                disabled={index === 0}
                onClick={() => _move(state, index, index - 1)}
              >
                ↑
              </Button>
              <Button
                title={t("board.down")}
                disabled={index === draft.length - 1}
                onClick={() => _move(state, index, index + 1)}
              >
                ↓
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <div class="dynacat-tools dynacat-tools--end">
        <Button onClick={() => (state.draft = null)}>
          {t("board.cancel")}
        </Button>
        <Button variant="primary" disabled={isBusy} onClick={() => _save(ctx)}>
          {t("board.save")}
        </Button>
      </div>
    </Card>
  );
};

const Dashboard = ({ data, draft, isBusy, canEdit }, { t }) => {
  if (data.error) return <Notice variant="error">{data.error}</Notice>;
  if (!data.page)
    return (
      <Notice>{t(canEdit ? "board.pickPage" : "board.signInPage")}</Notice>
    );
  const visible = data.cards.filter((card) => card.visible);
  return (
    <>
      {draft ? <Picker draft={draft} isBusy={isBusy} /> : null}
      <Widgets
        cards={visible}
        empty={t(canEdit ? "board.nothingEditor" : "board.nothingVisitor")}
      />
    </>
  );
};

export default function Board({ canEdit }, ctx) {
  const { state, t } = ctx;
  const { data, draft, isBusy, isGone } = state;
  if (!data || isGone) return null;
  return (
    <section class="dynacat-board">
      <header class="dynacat-split">
        <div class="dynacat-tools">
          <h2>Dynacat</h2>
          {canEdit && data.pages.length ? (
            <label class="dynacat-tools">
              <small>{t("board.page")}</small>
              <Select
                wrapClass="dynacat-select"
                disabled={isBusy}
                onChange={(event) =>
                  event.target.value && _choose(ctx, event.target.value)
                }
              >
                {data.page ? null : (
                  <option value="">{t("board.choosePage")}</option>
                )}
                {data.pages.map((page) => (
                  <option
                    value={page.slug}
                    selected={page.slug === data.page}
                  >{`${page.name} (${page.widgets})`}</option>
                ))}
              </Select>
            </label>
          ) : (
            <small class="dynacat-cut">{data.pageName || data.page}</small>
          )}
        </div>
        <div class="dynacat-tools">
          <Button
            disabled={isBusy}
            onClick={() => _whileBusy(state, () => _load(ctx, true))}
          >
            {t("board.refresh")}
          </Button>
          {canEdit ? (
            <Button
              disabled={Boolean(draft) || !data.page}
              onClick={() => (state.draft = data.cards)}
            >
              {t(draft ? "board.editing" : "board.customize")}
            </Button>
          ) : null}
        </div>
      </header>
      <Dashboard data={data} draft={draft} isBusy={isBusy} canEdit={canEdit} />
    </section>
  );
}

export async function mount({ onPhone }, ctx) {
  if (!onPhone && matchMedia(PHONE).matches) return;
  await _load(ctx);
  const seconds = Math.max(LEAST_SECONDS, ctx.state.data?.refreshSeconds || 0);
  const timer = setInterval(() => {
    if (!ctx.state.draft)
      _load(ctx).catch((err) => console.warn("[dynacat] refresh failed", err));
  }, seconds * 1000);
  return () => clearInterval(timer);
}
