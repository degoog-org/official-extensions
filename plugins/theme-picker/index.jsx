import { extension } from "degoog";
import Picker from "./picker.client.jsx";

export default extension({
  name: "Theme picker",
  description:
    "Adds a palette icon next to the settings icon. It opens a window with a preview of every installed theme, and clicking one switches this browser to it.",
  isClientExposed: false,

  command: {
    trigger: "themes",
    supportsNojs: false,
    execute: (_, { t }) => ({
      title: t("command.title"),
      html: <Picker label={t("command.open")} />,
    }),
  },

  slot: {
    position: "header",
    supportsNojs: false,
    execute: () => <Picker />,
  },
});
