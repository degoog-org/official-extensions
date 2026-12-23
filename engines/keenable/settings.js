export const SETTINGS_SCHEMA = [
  {
    key: "apiKey",
    label: "API Key",
    type: "password",
    secret: true,
    required: true,
    placeholder: "Enter your Keenable API key",
    description: "Get an API key at app.keenable.ai/console/api-keys",
  },
];
