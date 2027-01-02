import { extension } from "degoog";

export default extension({
  name: "Highlight Terms",
  description:
    "Wraps query-matching words in <strong> on result titles and snippets.",
  command: {
    isClientExposed: false,
    trigger: "highlight",
    aliases: ["hl"],
    supportsNojs: false,
    execute: (_args, { t }) => <p>{t("about")}</p>,
  },
});
