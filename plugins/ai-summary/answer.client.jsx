import { Button, raw } from "degoog";

const Skeleton = () => (
  <div class="ai-skeleton" aria-hidden="true">
    <div class="skeleton-line skeleton-line--snippet" />
    <div class="skeleton-line skeleton-line--snippet" />
    <div class="skeleton-line skeleton-line--snippet-short" />
  </div>
);

const Thoughts = ({ children }, { t }) => (
  <>
    <small class="ai-thinking">{t("thinking")}</small>
    <pre class="ai-thoughts"><span>{children}</span></pre>
  </>
);

export const Answer = ({ answer, onRetry }, { t }) => {
  const { status, html, thoughts, problem } = answer;
  if (status === "failed") {
    return <p class="ai-problem">{problem} {onRetry ? <Button class="ai-retry" onClick={onRetry}>{t("retry")}</Button> : null}</p>;
  }
  if (html) return <div class="ai-text">{raw(html)}</div>;
  return thoughts ? <Thoughts>{thoughts}</Thoughts> : <Skeleton />;
};
