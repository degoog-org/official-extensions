import { Button, Dialog, Loading } from "degoog";
import { searchFor, writeAsked } from "./asked.client.js";
import { doJob, newStores, readDesk, statusOf } from "./desk.client.js";
import { Missing, PageOf } from "./page-of.client.jsx";
import { View } from "./view.client.jsx";

const TYPING = 250;
const TAB_ROOM = 48;

let typing;
let latest = 0;

const _keepAddress = (text) => {
  const url = new URL(location.href);
  if (!url.searchParams.has("q")) return;
  url.searchParams.set("q", new URLSearchParams(searchFor(text)).get("q"));
  history.replaceState(history.state, "", url);
};

const Question = ({ state }, { t }) => {
  const { job, item } = state.question ?? {};
  const close = () => (state.question = null);
  const confirm = () => {
    close();
    void doJob(job, item, state, t);
  };
  const isRemoval = job === "remove";
  const [first, ...others] =
    item && !isRemoval ? newStores(item, state.desk) : [];
  return (
    <Dialog
      open={Boolean(item)}
      title={
        item
          ? t(isRemoval ? "ask.remove" : "ask.install", { name: item.name })
          : t("title")
      }
      onClose={close}
      footer={
        <Button variant={isRemoval ? "danger" : "primary"} onClick={confirm}>
          {t(isRemoval ? "remove" : "ask.confirm")}
        </Button>
      }
    >
      {isRemoval && <p>{t("ask.settings")}</p>}
      {first && (
        <p class="shop-asked">
          <b>{first.name}</b>
          <span>{first.git}</span>
        </p>
      )}
      {others.length > 0 && (
        <p>
          {t("ask.others")}{" "}
          {others.map(({ name, git }) => `${name}, ${git}`).join("; ")}
        </p>
      )}
    </Dialog>
  );
};

export default function Shop({ data, page }, { state, api, t }) {
  const shown = state.data ?? data;
  const load = async (asked, number = 1) => {
    latest += 1;
    const mine = latest;
    const text = writeAsked(asked);
    const next = await api("shelves", { asked: text, page: number });
    if (mine !== latest) return;
    const before = state.data ?? data;
    state.data =
      number > 1 ? { ...next, list: [...before.list, ...next.list] } : next;
    _keepAddress(text);
  };
  const desk = state.desk && {
    statusOf: (item) => statusOf(item, state),
    run: (job, item) => {
      if (
        job === "remove" ||
        (job === "install" && newStores(item, state.desk).length)
      )
        state.question = { job, item };
      else void doJob(job, item, state, t);
    },
  };
  const on = {
    ask: (asked) => {
      clearTimeout(typing);
      state.typed = null;
      state.data = { ...shown, asked: { ...shown.asked, ...asked } };
      void load(asked);
    },
    type: (words) => {
      clearTimeout(typing);
      state.typed = words;
      typing = setTimeout(
        () => void load({ ...(state.data ?? data).asked, words }),
        TYPING,
      );
    },
    more: () => load(shown.asked, shown.page + 1),
    open: async (item) => {
      state.open = item;
      state.page = null;
      state.shot = 0;
      const found = await api("page", { id: item.id }).catch(() => ({}));
      if (state.open?.id === item.id) state.page = found;
    },
  };
  const menu = {
    isOpen: Boolean(state.picking),
    words: state.finding ?? "",
    hasFilters: state.filters,
    typed: state.typed,
    toggle: () => {
      state.picking = !state.picking;
      state.finding = "";
    },
    find: (words) => (state.finding = words.toLowerCase()),
    toggleFilters: () => (state.filters = !state.filters),
  };
  const view = (found) =>
    found.item ? (
      <PageOf
        {...found}
        shot={state.shot}
        onShot={(place) => (state.shot = place)}
        desk={desk}
      />
    ) : (
      <Missing />
    );
  return (
    <>
      {page ? (
        view(page)
      ) : (
        <View data={shown} on={on} desk={desk} menu={menu} />
      )}
      <Dialog
        wide
        class="shop-dialog"
        open={Boolean(state.open)}
        title={state.open?.name ?? t("title")}
        onClose={() => (state.open = null)}
      >
        {state.page ? view(state.page) : <Loading />}
      </Dialog>
      <Question state={state} />
    </>
  );
}

const PICKER = ".store-repo-filter";

export async function mount({ admin }, { state, el, signal }) {
  const close = () => {
    if (state.picking) state.picking = false;
  };
  document.addEventListener(
    "pointerdown",
    ({ target }) => {
      if (!target.closest?.(PICKER)) close();
    },
    { signal },
  );
  const tab = el.querySelector(".filter-tab[aria-selected='true']");
  tab?.parentElement.scrollTo({ left: tab.offsetLeft - TAB_ROOM });
  el.addEventListener("keydown", ({ key }) => {
    if (key !== "Escape" || !state.picking) return;
    close();
    el.querySelector(`${PICKER} > button`)?.focus();
  });
  if (!admin) return;
  state.desk = await readDesk().catch((err) => {
    console.warn(`[community-store] ${err.message}`);
    return null;
  });
}
