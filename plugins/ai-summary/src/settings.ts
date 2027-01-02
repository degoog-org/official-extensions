import {
  ADAPTERS,
  EFFORT_ORDER,
  PROVIDER_LABELS,
  PROVIDER_ORDER,
  ProviderId,
  ReasoningEffort,
  ThinkingMode,
  TOKEN_PARAM_ORDER,
  TokenParam,
} from "../providers/index.ts";
import { DEFAULT_SYSTEM_PROMPT } from "./prompt.ts";

export const DEFAULT_TIMEOUT_S = 180;
export const DEFAULT_MAX_TOKENS = 2048;
export const FOLLOWUP_MIN_TOKENS = 512;

const asStr = (v) => (typeof v === "string" ? v : String(v ?? ""));
const asBool = (v) => v === "true" || v === true;
const asBoolOr = (v, fallback) =>
  v === true || v === "true" ? true : v === false || v === "false" ? false : fallback;

const normaliseProvider = (raw) => {
  const all = Object.values(ProviderId);
  return all.includes(raw) ? raw : ProviderId.OpenAICompat;
};

const normaliseTokenParam = (raw) => (
  TOKEN_PARAM_ORDER.includes(raw) ? raw : TokenParam.MaxTokens
);

const normaliseEffort = (raw) => (
  EFFORT_ORDER.includes(raw) ? raw : ReasoningEffort.Medium
);

const normaliseCompatProvider = (raw) => {
  const compat = [
    "",
    ProviderId.OpenAI,
    ProviderId.OpenRouter,
    ProviderId.Ollama,
    ProviderId.LlamaCpp,
    ProviderId.Vllm,
    ProviderId.LmStudio,
  ];
  return compat.includes(raw) ? raw : "";
};

export const parseSettings = (raw) => {
  const timeoutSeconds = parseFloat(asStr(raw["timeoutSeconds"]) || "") || DEFAULT_TIMEOUT_S;
  const maxTokens = parseInt(asStr(raw["maxTokens"]) || "", 10) || DEFAULT_MAX_TOKENS;
  const thinking = asStr(raw["enableThinking"]);
  return {
    provider: normaliseProvider(asStr(raw["provider"])),
    openAICompatProvider: normaliseCompatProvider(asStr(raw["openAICompatProvider"])),
    baseUrl: asStr(raw["baseUrl"]),
    model: asStr(raw["model"]),
    apiKey: asStr(raw["apiKey"]),
    extraHeaders: asStr(raw["extraHeaders"]),
    tokenParam: normaliseTokenParam(asStr(raw["tokenLimitParam"])),
    timeoutMs: Math.max(5, timeoutSeconds) * 1000,
    systemPrompt: asStr(raw["systemPrompt"]),
    maxTokens: Math.max(16, maxTokens),
    questionMarkOnly: asBool(raw["questionMarkOnly"]),
    askFirst: asBool(raw["askFirst"]),
    enableThinking: thinking === ThinkingMode.On,
    disableThinking: thinking === ThinkingMode.Off,
    reasoningEffort: normaliseEffort(asStr(raw["reasoningEffort"])),
    hideOnError: asBool(raw["hideOnError"]),
    enableInputStyling: asBool(raw["enableInputStyling"]),
    openLinksInNewTab: asBool(raw["openLinksInNewTab"]),
    mcp: { url: asStr(raw["mcpUrl"]).trim(), authToken: asStr(raw["mcpAuthToken"]).trim() },
    sendBrowserLanguage: asBoolOr(raw["sendBrowserLanguage"], true),
  };
};

const PROVIDER_KEY = "provider";

const asRules = (visibleWhen) => {
  if (!visibleWhen) return [];
  return Array.isArray(visibleWhen) ? visibleWhen : [visibleWhen];
};

const providerNotes = PROVIDER_ORDER.map((id) => ({
  key: `providerNotes-${id}`,
  label: `About ${PROVIDER_LABELS[id]}`,
  type: "info",
  description: ADAPTERS[id].settings.notes,
  visibleWhen: { key: PROVIDER_KEY, equals: id },
}));

const providerFields = () => {
  const byKey = new Map();
  for (const id of PROVIDER_ORDER) {
    for (const field of ADAPTERS[id].settings.fields) {
      const entry = byKey.get(field.key) ?? { field, ids: [] };
      entry.ids.push(id);
      byKey.set(field.key, entry);
    }
  }
  return [...byKey.values()].map(({ field, ids }) => ({
    ...field,
    visibleWhen: [{ key: PROVIDER_KEY, equals: ids }, ...asRules(field.visibleWhen)],
  }));
};

export const settingsSchema = [
  {
    key: PROVIDER_KEY,
    label: "Provider",
    type: "select",
    options: [...PROVIDER_ORDER],
    optionLabels: PROVIDER_ORDER.map((id) => PROVIDER_LABELS[id]),
    default: ProviderId.OpenAICompat,
    optionsFrom: {
      dependsOn: ["baseUrl"],
      refreshLabel: "Detect",
      emptyHint: "Pick one, or fill in the base URL below and hit Detect.",
    },
    description:
      "Which API degoog talks. The fields below change to match it. **Detect** asks the base URL what it is and picks for you.",
  },
  ...providerNotes,
  {
    key: "baseUrl",
    label: "API base URL",
    type: "url",
    placeholder: "Blank uses the provider default",
    description:
      "Blank uses the default for the provider above. A bare origin gets the standard path added.",
  },
  {
    key: "apiKey",
    label: "API key",
    type: "password",
    secret: true,
    placeholder: "Leave blank for local servers",
    description: "Sent only from this server, never to the browser.",
  },
  {
    key: "model",
    label: "Model",
    type: "text",
    required: true,
    placeholder: "gpt-4o-mini / gemini-flash-latest / claude-haiku-4-5",
    optionsFrom: {
      dependsOn: ["provider"],
      refreshLabel: "Fetch models",
      emptyHint: "Fetch models to list what this endpoint serves, or type any model id.",
    },
    description:
      "Model id. Reasoning models work; their thoughts stream live and clear when the answer starts.",
  },
  {
    key: "enableThinking",
    label: "Thinking",
    type: "select",
    options: [ThinkingMode.Auto, ThinkingMode.On, ThinkingMode.Off],
    optionLabels: ["Auto (default)", "On", "Off"],
    default: ThinkingMode.Auto,
    description:
      "Auto lets the model decide. On or Off may error on models that don't support them.",
  },
  ...providerFields(),
  {
    key: "maxTokens",
    label: "Max tokens",
    type: "text",
    placeholder: "2048",
    description:
      "Cap on the response length. Default `2048`. Reasoning models spend tokens on thinking too, so give them `4096` or more.",
  },
  {
    key: "questionMarkOnly",
    label: "Only trigger on questions (?)",
    type: "toggle",
    description: "Only summarize when the query ends with `?`.",
  },
  {
    key: "askFirst",
    label: "Ask before summarizing",
    type: "toggle",
    description:
      "Shows a button and sends nothing to the provider until it is clicked. With **Only trigger on questions** also on, queries ending in `?` are summarized right away and the rest wait for a click.",
  },
  {
    key: "hideOnError",
    label: "Hide summary on error or timeout",
    type: "toggle",
    description: "Removes the summary box instead of showing an error when the provider fails or times out.",
  },
  {
    key: "openLinksInNewTab",
    label: "Open links in a new tab",
    type: "toggle",
    description: "Opens citations, sources and links in the answer in a new tab.",
  },
  {
    key: "enableInputStyling",
    label: "Enable input styling",
    type: "toggle",
    description: "Adds a rotating rainbow border to the follow-up input while it has focus. Purely for show.",
  },
  {
    key: "mcpUrl",
    label: "Degoog MCP URL",
    type: "url",
    placeholder: "http://degoog-mcp:4443/mcp",
    description:
      "Optional. A [degoog MCP](https://github.com/degoog-org/mcp) endpoint. When set, follow-up replies can run more searches and read result pages, with every provider except Perplexity. The summary always works from the results on the page. The model needs tool calling.",
  },
  {
    key: "mcpAuthToken",
    label: "Degoog MCP token",
    type: "password",
    secret: true,
    visibleWhen: { key: "mcpUrl", notEquals: "" },
    placeholder: "Leave blank if the MCP has no token",
    description: "Sent as a bearer token to the MCP above, only from this server.",
  },
  {
    key: "extraHeaders",
    label: "Extra request headers",
    type: "textarea",
    advanced: true,
    placeholder: "x-opencode-session: {{session}}",
    description:
      "One `Name: value` per line, sent with every request to your provider. `{{session}}` becomes a stable id for the conversation, which is what OpenCode Go wants in `x-opencode-session`. Lines starting with `#` are ignored, and `Content-Type` and `Accept` cannot be overridden.",
  },
  {
    key: "timeoutSeconds",
    label: "Timeout (seconds)",
    type: "text",
    advanced: true,
    placeholder: "180",
    description: "Seconds to wait before giving up. Default `180`.",
  },
  {
    key: "systemPrompt",
    label: "System prompt",
    type: "textarea",
    advanced: true,
    default: DEFAULT_SYSTEM_PROMPT,
    description: "Sent before the search results when writing the summary. Edit it freely, or clear it to go back to the built-in one.",
  },
];

let _current = parseSettings({});

export const currentSettings = () => _current;

export const keepSettings = (raw) => {
  _current = parseSettings(raw ?? {});
  return _current;
};
