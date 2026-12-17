export const SETTINGS_SCHEMA = [
  {
    key: "apiKey",
    label: "API Key",
    type: "password",
    secret: true,
    required: true,
    placeholder: "bsk_live_v1_...",
    description: "Get an API key at brave.com/search/api. To access Brave Admin API usage metrics, create a dedicated API key for this engine instead of using the initial search 'Plan key'.",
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
    description: "Optional. Admin key with the `usage:read` scope, used to read monthly usage in the `/settings/API playground`menu or Notification Center plugin. Admin keys cannot run searches.",
  },
];
