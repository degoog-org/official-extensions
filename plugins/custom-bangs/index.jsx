import { extension } from "degoog";
import { addressOf } from "./address.client.js";
import { bangsOf } from "./bangs.ts";
import Bangs from "./list.client.jsx";

const _shown = (bang) => ({
  shortcut: bang.shortcut,
  name: bang.name || bang.shortcut,
  url: bang.url,
  example: addressOf(bang, "query"),
  phrases: bang.naturalLanguage ? bang.naturalLanguagePhrases : "",
});

export default extension({
  name: "Custom Bangs",
  description:
    "Make your own bang shortcuts that send you to any site, with your query dropped into a URL template if you want. Type !<shortcut> terms, with the bang at the start or the end.",
  settingsSchema: [
    {
      key: "intro",
      label: "How it works",
      type: "info",
      description:
        "Each bang has a shortcut, like gh, and a URL template. Use {{{s}}} or %s in the URL template where the typed query should go. Then type `!gh degoog` or `degoog !gh` in the search bar.",
    },
    {
      key: "bangs",
      label: "Custom bangs",
      type: "list",
      addLabel: "+ Add bang",
      description:
        "Snap domain, regex and the toggles are optional. When a bang has no query, Open base path or Open snap domain decides where it goes.",
      itemSchema: [
        {
          key: "name",
          label: "Bang name",
          type: "text",
          placeholder: "GitHub",
        },
        { key: "shortcut", label: "Shortcut", type: "text", placeholder: "gh" },
        {
          key: "url",
          label: "URL template",
          type: "text",
          placeholder: "https://github.com/search?q=%s",
        },
        {
          key: "snapDomain",
          label: "Domain for snaps",
          type: "text",
          placeholder: "github.com",
        },
        {
          key: "regex",
          label: "Regex to parse query terms",
          type: "text",
          placeholder: "",
        },
        {
          key: "naturalLanguage",
          label: "Natural language",
          type: "toggle",
          description:
            "Lets the phrases below fire this bang without typing !.",
        },
        {
          key: "naturalLanguagePhrases",
          label: "Natural language phrases",
          type: "text",
          placeholder: "github, search github, find repo",
          description:
            "Comma-separated. A search that is one of these phrases, alone or followed by query terms, goes through this bang.",
          visibleWhen: { key: "naturalLanguage", equals: "true" },
        },
        {
          key: "openSnap",
          label: "Open snap domain when no query",
          type: "toggle",
        },
        {
          key: "openBase",
          label: "Open base path when no query",
          type: "toggle",
        },
        {
          key: "encodeQuery",
          label: "URL-encode the query",
          type: "toggle",
          default: "true",
        },
        {
          key: "spaceToPlus",
          label: "Encode spaces as plus (+)",
          type: "toggle",
          default: "true",
        },
      ],
    },
  ],
  command: {
    isClientExposed: false,
    trigger: "custom-bangs",
    aliases: ["bangs", "cb"],
    supportsNojs: false,
    execute: (_args, ctx) => {
      const bangs = bangsOf(ctx);
      if (bangs.length) return <Bangs bangs={bangs.map(_shown)} />;
      return (
        <>
          <p>{ctx.t("empty")}</p>
          <p>{ctx.t("placeholder")}</p>
        </>
      );
    },
  },
  routes: [
    {
      method: "get",
      path: "/bangs",
      rateLimit: false,
      doc: {
        summary: "List custom bangs",
        description:
          "Every configured custom bang, as saved in settings after clean-up.",
        response: "json",
        responseSchema: {
          type: "object",
          properties: {
            bangs: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  shortcut: {
                    type: "string",
                    description: "Typed after ! to fire the bang.",
                  },
                  url: {
                    type: "string",
                    description:
                      "URL template, with {{{s}}} or %s where the query goes.",
                  },
                  snapDomain: { type: "string" },
                  regex: { type: "string" },
                  naturalLanguage: { type: "boolean" },
                  naturalLanguagePhrases: {
                    type: "string",
                    description:
                      "Comma-separated phrases that fire the bang without !.",
                  },
                  openSnap: { type: "boolean" },
                  openBase: { type: "boolean" },
                  encodeQuery: { type: "boolean" },
                  spaceToPlus: { type: "boolean" },
                },
              },
            },
          },
        },
      },
      handler: (_request, ctx) => Response.json({ bangs: bangsOf(ctx) }),
    },
  ],
});
