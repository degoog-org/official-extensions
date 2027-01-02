import { Button, Icon, Textarea } from "degoog";
import {
  ask,
  closeSummary,
  fitInput,
  onQuestionKey,
  openSummary,
  pokeRobot,
  sourcesIn,
  startSummary,
} from "./actions.client.js";
import { WAITING } from "./stream.client.js";
import { Answer } from "./answer.client.jsx";
import { Cited, startCites } from "./cited.client.jsx";
import { SitesButton, SiteStrip } from "./sites.client.jsx";
import { Turn } from "./turn.client.jsx";

const FILLING_LINES = 7;

const _toggle = (list = [], index) =>
  list.includes(index)
    ? list.filter((each) => each !== index)
    : [...list, index];

const Chat = ({ props }, ctx) => {
  const { state, t } = ctx;
  const { turns = [], openTurns = [] } = state;
  const retry = (turn) => () =>
    ask(props, ctx, turn.question, turns.slice(0, -1));
  return (
    <div class="ai-chat">
      {turns.map((turn, index) => (
        <Turn
          key={`turn-${index}`}
          turn={turn}
          sources={sourcesIn(props, ctx)}
          isOpen={openTurns.includes(index)}
          onSites={() => (state.openTurns = _toggle(openTurns, index))}
          onRetry={index === turns.length - 1 && retry(turn)}
        />
      ))}
      <div
        key="input"
        class={props.hasRainbow ? "ai-input ai-input--rainbow" : "ai-input"}
      >
        <Textarea
          class="ai-field"
          placeholder={t("follow-up-placeholder")}
          aria-label={t("follow-up-placeholder")}
          rows={1}
          onInput={({ target }) => fitInput(target)}
          onKeydown={(event) => onQuestionKey(props, ctx, event)}
        />
      </div>
    </div>
  );
};

const Body = ({ props }, ctx) => {
  const { state, t } = ctx;
  const { summary = WAITING, isOpen, isShort } = state;
  const hasFailed = summary.status === "failed";
  const isClipped = !isOpen && !isShort && !hasFailed;
  return (
    <>
      <div
        key="answer"
        class={isClipped ? "ai-answer ai-answer--clipped" : "ai-answer"}
      >
        <Answer
          answer={summary}
          lines={FILLING_LINES}
          onRetry={() => startSummary(props, ctx, true)}
        />
      </div>
      {isOpen && summary.status === "done" ? (
        <Chat key="chat" props={props} />
      ) : null}
      {hasFailed ? null : isOpen ? (
        <Button key="less" class="ai-less" onClick={() => closeSummary(ctx)}>
          {t("show-less")} <Icon name="caret-up" />
        </Button>
      ) : (
        <Button
          key="more"
          class="ai-more"
          onClick={() => openSummary(ctx, true)}
        >
          {t("read-more")} <Icon name="caret-down" />
        </Button>
      )}
    </>
  );
};

export default function Summary(props, ctx) {
  const { state, t } = ctx;
  const sources = props.sources.map((source) =>
    sourcesIn(props, ctx).find(({ index }) => index === source.index),
  );
  const isAsking = props.waitsForClick && !state.summary;
  return (
    <section class="ai-summary" aria-label={t("badge")} tabindex="-1">
      <div key="head" class="ai-head">
        <strong class="ai-title">
          <span class="ai-robot" onClick={() => pokeRobot(ctx)}>
            <Icon name="robot" />
          </span>{" "}
          {t("badge")}
        </strong>
        <SitesButton
          sources={sources}
          isOpen={Boolean(state.showsSites)}
          onClick={() => (state.showsSites = !state.showsSites)}
        />
      </div>
      {state.showsSites ? <SiteStrip key="sites" sources={sources} /> : null}
      {isAsking ? (
        <Button
          key="more"
          class="ai-more"
          onClick={() => startSummary(props, ctx, true)}
        >
          {t("summarize")}
        </Button>
      ) : (
        <Body props={props} />
      )}
      <Cited key="cited" sources={sourcesIn(props, ctx)} />
    </section>
  );
}

export const mount = (props, ctx) => {
  const { el, signal, state } = ctx;
  startCites(ctx);
  el.addEventListener(
    "focusin",
    ({ target }) => {
      const answer = target.closest(".ai-answer--clipped");
      if (!answer || !target.matches(":focus-visible")) return;
      openSummary(ctx);
      answer.scrollTop = 0;
    },
    { signal },
  );
  el.addEventListener(
    "error",
    ({ target }) => {
      if (!target.matches?.("img")) return;
      const address = target.getAttribute("src");
      state.sources = sourcesIn(props, ctx).map((source) =>
        source.favicon === address ? { ...source, favicon: "" } : source,
      );
      if (target.closest(".ai-cite")) target.remove();
    },
    { signal, capture: true },
  );
  if (!props.waitsForClick) startSummary(props, ctx);
};
