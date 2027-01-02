export default {
  isClientExposed: false,
  name: "Theme picker",
  description:
    "Adds a palette icon next to the settings icon. It opens a window with a preview of every installed theme, and clicking one switches this browser to it.",
  trigger: "themes",
  aliases: [],

  async execute() {
    return {
      title: "{{ t:theme-picker-command.command.title }}",
      html: `<div class="theme-picker-command"><button type="button" class="degoog-btn degoog-btn--secondary" data-theme-picker-open>{{ t:theme-picker-command.command.open }}</button></div>`,
    };
  },
};
