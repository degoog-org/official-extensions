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
];
