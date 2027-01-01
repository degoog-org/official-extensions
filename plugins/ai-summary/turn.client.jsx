import { stepLine } from "./stream.client.js";
import { Answer } from "./answer.client.jsx";
import { SitesButton, sitesOf, SiteStrip } from "./sites.client.jsx";

const _pagesRead = (reads) =>
  reads.reduce((sum, { count }) => sum + (Number(count) || 0), 0) ||
  reads.filter(({ count }) => count == null).length;

const _searches = (all, t) => {
  const worked = all.filter(({ ok }) => ok);
  if (!all.length) return "";
  if (!worked.length) return t("activity-search-failed");
  if (worked.every(({ count }) => count === 0))
    return t("activity-search-empty");
  return worked.length > 1
    ? t("activity-searched-n", { n: worked.length })
    : t("activity-searched");
};

const _reads = (all, t) => {
  const pages = _pagesRead(all.filter(({ ok }) => ok));
  if (!all.length) return "";
  if (!pages) return t("activity-read-failed");
  return pages > 1
    ? t("activity-read-n", { n: pages })
    : t("activity-read-one");
};

const _activity = ({ step, results, usesTools }, t) => {
  if (step) return stepLine(step, t);
  const by = (wanted) => results.filter(({ key }) => key === wanted);
  const done = [_searches(by("tool-search"), t), _reads(by("tool-read"), t)]
    .filter(Boolean)
    .join(" · ");
  return done || (usesTools ? t("activity-none") : "");
};

export const Turn = ({ turn, sources, isOpen, onSites, onRetry }, { t }) => {
  const { question, answer } = turn;
  const activity = _activity(answer, t);
  const sites = sitesOf(answer, sources);
  return (
    <div class="ai-turn">
      <p key="question" class="ai-question">
        {question}
      </p>
      {activity || sites.length ? (
        <div key="head" class="ai-head">
          <small
            class={
              answer.step ? "ai-activity ai-activity--live" : "ai-activity"
            }
          >
            {activity}
          </small>
          {sites.length ? (
            <SitesButton
              sources={sites}
              hasLetters
              isOpen={isOpen}
              onClick={onSites}
            />
          ) : null}
        </div>
      ) : null}
      {isOpen && sites.length ? (
        <SiteStrip key="sites" sources={sites} />
      ) : null}
      <Answer key="answer" answer={answer} onRetry={onRetry} />
    </div>
  );
};
