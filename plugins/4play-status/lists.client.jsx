import { Badge, Button, Dialog, Icon } from "degoog";
import { clear } from "./live.client.js";
import { duration, Empty, Left, Row, Section } from "./parts.client.jsx";

const Route = ({ route }, { t }) => {
  if (route.kind === "direct")
    return <Badge tooltip={t("route.directHint")}>{t("route.direct")}</Badge>;
  if (route.kind === "own")
    return (
      <Badge tooltip={t("route.ownHint")}>
        <b>{t("route.own")}</b> {route.label}
      </Badge>
    );
  if (route.known === false)
    return <Badge tooltip={t("route.retiredHint")}>{t("route.retired")}</Badge>;
  const site = route.site || t("route.thisSite");
  return (
    <>
      <Badge>
        <b>
          {route.position
            ? t("route.numbered", { number: route.position })
            : t("route.proxy")}
        </b>{" "}
        {route.label}
      </Badge>
      {route.benchedUntil ? (
        <Badge class="danger" tooltip={t("route.benchedHint", { site })}>
          {t("route.benched")} <Left until={route.benchedUntil} />
        </Badge>
      ) : null}
      {!route.benchedUntil && route.current === false ? (
        <Badge tooltip={t("route.staleHint", { site })}>
          {t("route.stale")}
        </Badge>
      ) : null}
    </>
  );
};

const _toneOf = ({ blocked, alive }) => {
  if (blocked) return "danger";
  return alive ? "success" : "muted";
};

const State = ({ session, at }, { t }) => {
  if (session.blocked)
    return (
      <>
        {t("session.blocked")} <Left until={at + session.cooldownLeftMs} />
      </>
    );
  return t(session.alive ? "session.primed" : "session.cold", {
    time: duration(at + session.expiresInMs - Date.now()),
  });
};

const _aboutSession = (
  { containerLabel, container, ageMs, blocked, reason },
  t,
) =>
  [
    t("session.container", { name: containerLabel || container || "default" }),
    ageMs !== null &&
      ageMs !== undefined &&
      t("session.warmed", { time: duration(ageMs) }),
    blocked && reason,
  ]
    .filter(Boolean)
    .join(" | ");

const Session = ({ session, at }, ctx) => (
  <Row
    tone={_toneOf(session)}
    name={session.origin}
    about={_aboutSession(session, ctx.t)}
    badges={session.route ? <Route route={session.route} /> : null}
    state={<State session={session} at={at} />}
  >
    <Button
      variant="icon"
      title={ctx.t("session.clear")}
      aria-label={ctx.t("session.clear")}
      disabled={ctx.state.isBusy}
      onClick={() => clear(ctx, { scope: "session", key: session.key })}
    >
      <Icon name="xmark" />
    </Button>
  </Row>
);

const TaggedAlong = ({ sessions, at }, { state, t }) => (
  <Dialog
    open={state.isShowingMore}
    title={t("tagged.title")}
    onClose={() => (state.isShowingMore = false)}
  >
    <p>
      <small>{t("tagged.about")}</small>
    </p>
    {sessions.length ? (
      sessions.map((session) => (
        <Session key={session.key} session={session} at={at} />
      ))
    ) : (
      <Empty icon="mug-hot">{t("tagged.none")}</Empty>
    )}
  </Dialog>
);

export const Sessions = ({ status }, { state, t }) => {
  const { sessions, taggedAlong, updatedAt: at } = status;
  const more = taggedAlong.length ? (
    <Button
      class="end"
      title={t("tagged.hint")}
      onClick={() => (state.isShowingMore = true)}
    >
      {t("tagged.open", { count: taggedAlong.length })}
    </Button>
  ) : null;
  return (
    <Section title={t("session.title")} count={sessions.length} more={more}>
      {sessions.length ? (
        sessions.map((session) => (
          <Session key={session.key} session={session} at={at} />
        ))
      ) : (
        <Empty icon="mug-hot">{t("session.none")}</Empty>
      )}
      <TaggedAlong sessions={taggedAlong} at={at} />
    </Section>
  );
};

export const Captchas = ({ tabs, firefox }, ctx) => {
  const { state, t } = ctx;
  const dismiss = (tabId) => clear(ctx, { scope: "captcha", tabId });
  if (!tabs.length) return null;
  return (
    <Section
      title={t("captcha.title")}
      count={tabs.length}
      more={
        <Button
          class="end"
          title={t("captcha.dismissAllHint")}
          disabled={state.isBusy}
          onClick={() => dismiss()}
        >
          {t("captcha.dismissAll")}
        </Button>
      }
    >
      {tabs.map(({ id, title, url, containerLabel, container }) => {
        const name = title || url || t("captcha.tab", { id });
        return (
          <Row
            key={id}
            tone="danger"
            name={name}
            about={t("captcha.about", {
              id,
              name: containerLabel || container || "default",
            })}
            state={t("captcha.waiting")}
          >
            {firefox ? (
              <Button
                variant="primary"
                href={firefox}
                target="_blank"
                rel="noopener noreferrer"
                title={t("captcha.solveHint", { id })}
              >
                <Icon name="fa-brands fa-firefox-browser" />{" "}
                {t("captcha.solve")}
              </Button>
            ) : null}
            <Button
              title={t("captcha.dismissHint", { name })}
              disabled={state.isBusy}
              onClick={() => dismiss(id)}
            >
              {t("captcha.dismiss")}
            </Button>
          </Row>
        );
      })}
    </Section>
  );
};

export const Proxies = ({ lineup }, { t }) =>
  lineup.length ? (
    <Section title={t("proxy.title")} count={lineup.length}>
      {lineup.map(({ position, label, benched }) => (
        <Row
          key={position}
          tone={benched.length ? "danger" : "success"}
          name={t("route.numbered", { number: position })}
          about={label}
          state={
            benched.length
              ? t(
                  benched.length === 1
                    ? "proxy.benchedOne"
                    : "proxy.benchedMany",
                  { count: benched.length },
                )
              : t("proxy.ready")
          }
          badges={
            benched.length
              ? benched.map(({ site, trigger, until }) => (
                  <Badge class="danger" tooltip={trigger}>
                    {site} <Left until={until} />
                  </Badge>
                ))
              : null
          }
        />
      ))}
    </Section>
  ) : null;
