import { DEFAULT_API_URL, MAX_PAGE } from "./const/api.js";

export const SETTINGS_SCHEMA = [
  {
    key: "apiKey",
    label: "API Key",
    type: "password",
    secret: true,
    required: true,
    placeholder: "Enter your Kagi API key",
    description: "Create one at kagi.com/api/keys. The Search API is billed per request, separately from a Kagi subscription.",
  },
  {
    key: "safeSearch",
    label: "Safe Search",
    type: "toggle",
    default: "true",
    description: "Leave out potentially NSFW results.",
  },
  {
    key: "lensId",
    label: "Lens",
    type: "text",
    placeholder: "Lens ID or kagi.com/lenses URL",
    description: "Optional. Apply a built-in or shared Kagi lens to every search.",
  },
  {
    key: "maxPages",
    label: "Max pages",
    type: "number",
    default: String(MAX_PAGE),
    min: "1",
    max: String(MAX_PAGE),
    description: `Every page is a billed request. Kagi serves up to ${MAX_PAGE}.`,
  },
  {
    key: "apiUrl",
    label: "API endpoint",
    type: "url",
    default: DEFAULT_API_URL,
    placeholder: DEFAULT_API_URL,
    description: "Only change this if you send Kagi requests through a proxy or a different endpoint.",
    advanced: true,
  },
];
