export const SETTINGS_SCHEMA = [
  {
    key: "resultsFormat",
    label: "Results format",
    type: "select",
    options: ["json", "html"],
    optionLabels: ["JSON results", "HTML results"],
    default: "json",
    description: "Which Google Images response the results come from. With the 4play (lolcat) transport, HTML results are always used.",
  },
  {
    key: "jsonFormatInfo",
    label: "JSON results",
    type: "info",
    description:
      "JSON results don't work through [4play (lolcat)](https://github.com/degoog-org/official-extensions/tree/main/transports/lolcat-4play), so HTML results are used when it is this engine's transport.",
    visibleWhen: { key: "resultsFormat", equals: "json" },
  },
  {
    key: "htmlFormatInfo",
    label: "HTML results",
    type: "info",
    description:
      "For HTML results, install [4play (lolcat)](https://github.com/degoog-org/official-extensions/tree/main/transports/lolcat-4play) from the Store tab.",
    visibleWhen: { key: "resultsFormat", equals: "html" },
  },
  {
    key: "safeSearch",
    label: "Safe search",
    type: "select",
    options: ["off", "moderate", "on"],
    default: "moderate",
    description: "Hides explicit content from image results.",
  },
];
