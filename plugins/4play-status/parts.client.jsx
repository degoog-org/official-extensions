import { Badge, Card, Icon } from "degoog";

const SECOND = 1000;

export const duration = (ms) => {
  if (ms === null || ms === undefined || ms < 0) return "n/a";
  const seconds = Math.round(ms / SECOND);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${minutes % 60}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
};

export const Left = ({ until }, { t }) => {
  const left = until - Date.now();
  return left > 0 ? t("left", { time: duration(left) }) : t("now");
};

export const Empty = ({ icon, children }) => (
  <Card class="empty">
    <Icon name={icon} />
    <p>{children}</p>
  </Card>
);

export const Header = ({ about, children }, { t }) => (
  <header class="line wrap">
    <span class="mark">
      <Icon name="tower-broadcast" />
    </span>
    <div class="facts">
      <h2>{t("heading")}</h2>
      <small>{about}</small>
    </div>
    {children}
  </header>
);

export const Locked = ({ by }, { t }) => (
  <div class="card">
    <Header about={t("adminOnly")} />
    <Empty icon="lock">{t(`locked.${by}`)}</Empty>
  </div>
);

export const Row = ({ tone, name, about, badges, state, children }) => (
  <Card class="line row">
    <span class={`dot ${tone}`} />
    <div class="facts">
      <strong>{name}</strong>
      <small>{about}</small>
      {badges ? <div class="line wrap badges">{badges}</div> : null}
    </div>
    <Badge class={`state ${tone}`}>{state}</Badge>
    {children}
  </Card>
);

export const Section = ({ title, count, more, children }) => (
  <section>
    <div class="line">
      <h3>{title}</h3>
      <Badge>{count}</Badge>
      {more}
    </div>
    {children}
  </section>
);
