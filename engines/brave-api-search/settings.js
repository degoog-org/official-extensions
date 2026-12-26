export const SETTINGS_SCHEMA = [
  {
    key: "apiKey",
    label: "API Key",
    type: "password",
    secret: true,
    required: true,
    placeholder: "bsk_live_v1_...",
    description: "Get an API key at brave.com/search/api. Usage metrics need the separate Admin Key below.",
  },
  {
    key: "safeSearch",
    label: "Safe Search",
    type: "select",
    options: ["off", "moderate", "strict"],
    default: "moderate",
    description: "Filter explicit content from results.",
  },
  {
    key: "adminKey",
    label: "Admin Key",
    type: "password",
    secret: true,
    placeholder: "bsk_admin_live_...",
    description: "Optional. Admin key with the `usage:read` scope, used by the engine's `/usage` route (listed in the API playground) to read this month's usage. Admin keys cannot run searches.",
  },
];
