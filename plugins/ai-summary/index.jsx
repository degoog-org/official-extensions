import { extension } from "degoog";
import Summary from "./summary.client.jsx";
import { connect, forgetDetection } from "./providers/index.ts";
import { forgetMcp } from "./src/mcp.ts";
import { fieldOptions } from "./src/options.ts";
import { buildSources } from "./src/results.ts";
import { routes } from "./src/routes.ts";
import {
  currentSettings,
  keepSettings,
  settingsSchema,
} from "./src/settings.ts";
import { waitsForClick, wantsPanel } from "./src/when.ts";

export default extension({
  name: "AI Summary",
  description:
    "Streams an AI-written summary with inline citations to its sources. Works with OpenAI-compatible APIs (Ollama included), Google Gemini and Anthropic Claude.",
  isClientExposed: false,
  settingsSchema,
  init: connect,
  configure: (settings) => {
    forgetDetection(keepSettings(settings).baseUrl);
    forgetMcp();
  },
  getFieldOptions: fieldOptions,
  slot: {
    position: "at-a-glance",
    waitForResults: true,
    supportsNojs: false,
    trigger: wantsPanel,
    execute: (query, { results, signFaviconUrl }) => {
      if (!results?.length) return null;
      const { hideOnError, enableInputStyling, openLinksInNewTab } =
        currentSettings();
      return (
        <Summary
          query={query.trim()}
          sources={buildSources(results, signFaviconUrl)}
          waitsForClick={waitsForClick(query)}
          hidesErrors={hideOnError}
          hasRainbow={enableInputStyling}
          opensTabs={openLinksInNewTab}
        />
      );
    },
  },
  routes,
});
