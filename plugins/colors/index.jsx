import { extension } from "degoog";
import Palette from "./palette.client.jsx";
import { BOXES } from "./swatches.client.js";

export default extension({
  name: "Colors",
  description:
    "Generate a five-color palette. Space to shuffle, click to lock.",
  isClientExposed: false,
  command: {
    trigger: "colors",
    aliases: ["coolors", "palette", "colour", "colours"],
    naturalLanguagePhrases: [
      "color palette",
      "colour palette",
      "generate colors",
      "random palette",
      "coolors",
    ],
    supportsNojs: false,
    execute: (args, ctx) => ({
      title: ctx.t("colors-command.title"),
      html: (
        <Palette
          seeds={args.trim().split(/\s+/).filter(Boolean).slice(0, BOXES)}
        />
      ),
    }),
  },
});
