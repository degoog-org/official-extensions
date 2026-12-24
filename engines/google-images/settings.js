export const SETTINGS_SCHEMA = [
  {
    key: "resultsFormat",
    label: "Results format",
    type: "select",
    options: ["json", "html"],
    optionLabels: ["JSON results", "HTML results"],
    default: "json",
    description: "Which Google Images response the results come from. With 4play (lolcat), newer degoog versions always use HTML results, whatever you pick here.",
  },
  {
    key: "jsonFormatInfo",
    label: "JSON results",
    type: "info",
    description:
      "JSON results are for transports that send plain requests, such as Fetch or Curl, and Google often refuses those. With 4play (lolcat), pick HTML results.",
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
