import { dictation } from "./dictation.client.js";

const MIC = '[data-action-id$="voice-search-mic"]';

const _micOnPage = () =>
  document.querySelector(`#results-search-bar ${MIC}`) ??
  document.querySelector(MIC);

export default (ctx) => {
  ctx.onSearchButton("mic", dictation(ctx));
  document.addEventListener("click", ({ target }) => {
    if (target.closest?.(".voice-search-start")) _micOnPage()?.click();
  });
};
