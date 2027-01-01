import { Button, Loading, Notice, raw } from "degoog";

const Thoughts = ({ children }, { t }) => (
  <>
    <small class="ai-thinking">{t("thinking")}</small>
    <pre class="ai-thoughts">
      <span>{children}</span>
    </pre>
  </>
);

export const Answer = ({ answer, lines = 3, onRetry }, { t }) => {
  const { status, html, thoughts, problem } = answer;
  if (status === "failed") {
    return (
      <Notice variant="error">
        {problem}{" "}
        {onRetry ? (
          <Button class="ai-retry" onClick={onRetry}>
            {t("retry")}
          </Button>
        ) : null}
      </Notice>
    );
  }
  if (html) return <div class="ai-text">{raw(html)}</div>;
  return thoughts ? <Thoughts>{thoughts}</Thoughts> : <Loading lines={lines} />;
};
