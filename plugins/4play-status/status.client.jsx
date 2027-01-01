import { Button, Icon, Loading, Notice } from "degoog";
import { clear, follow, load, test } from "./live.client.js";
import { Captchas, Proxies, Sessions } from "./lists.client.jsx";
import { duration, Empty, Header, Locked } from "./parts.client.jsx";
import { Tiles } from "./tiles.client.jsx";

const BARE_HOST = /^[\w.-]+(:\d+)?(\/.*)?$/;

const _address = (typed = "") =>
  BARE_HOST.test(typed) ? `http://${typed}` : typed;

const LIVE = { true: "live.on", false: "live.off" };

const Actions = ({ data, firefox }, ctx) => {
  const { state, t } = ctx;
  return (
    <div class="line wrap end">
      <Button
        variant="icon"
        title={t("actions.refresh")}
        aria-label={t("actions.refresh")}
        onClick={() => load(ctx)}
      >
        <Icon name="rotate" />
      </Button>
      {firefox ? (
        <Button
          variant="primary"
          href={firefox}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="fa-brands fa-firefox-browser" /> {t("actions.firefox")}
        </Button>
      ) : null}
      {data?.transport ? (
        <Button disabled={state.isBusy} onClick={() => test(ctx)}>
          <Icon name="vial" /> {t("actions.test")}
        </Button>
      ) : null}
      {data?.status ? (
        <Button
          variant="danger"
          disabled={state.isBusy}
          onClick={() => clear(ctx, { scope: "all" })}
        >
          <Icon name="broom" /> {t("actions.clearAll")}
        </Button>
      ) : null}
    </div>
  );
};

const Body = ({ data, firefox }, { state, t }) => {
  if (!data) return <Loading label={t("loading")} />;
  const { status, transport, proxies, hint } = data;
  if (!status)
    return <Empty icon={transport ? "moon" : "satellite-dish"}>{hint}</Empty>;
  const tabs = Array.isArray(status.captchaTabs) ? status.captchaTabs : [];
  return (
    <>
      <Tiles status={status} lineup={proxies} />
      <Captchas tabs={tabs} firefox={firefox} />
      <Sessions status={status} />
      <Proxies lineup={proxies} />
      <p>
        <small>
          {t("updated", { time: duration(Date.now() - status.updatedAt) })} |{" "}
          {t(LIVE[state.isLive] ?? "live.connecting")}
        </small>
      </p>
    </>
  );
};

const _about = (data, t) =>
  data ? data.transport || t("noTransport") : t("looking");

export default function Status({ lock }, { state, t }) {
  const { data, note } = state;
  const lockedBy = "lock" in state ? state.lock : lock;
  if (lockedBy) return <Locked by={lockedBy} />;
  const firefox = _address(data?.firefoxUrl);
  return (
    <div class="card">
      <Header about={_about(data, t)}>
        <Actions data={data} firefox={firefox} />
      </Header>
      {note ? (
        <div role="status">
          <Notice
            variant={note.tone === "danger" ? "error" : (note.tone ?? "info")}
          >
            {note.text}
          </Notice>
        </div>
      ) : null}
      <Body data={data} firefox={firefox} />
    </div>
  );
}

export const mount = ({ lock }, ctx) => {
  const start = follow(ctx);
  if (!lock) return void start();
};
