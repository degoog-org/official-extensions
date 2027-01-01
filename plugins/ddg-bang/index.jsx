import { Card, List, extension } from "degoog";

const _address = (words) =>
  `https://duckduckgo.com/?q=${encodeURIComponent(`!${words.replace(/^[!\s]+/, "")}`)}`;

const Help = (_props, { t }) => (
  <Card title={t("help.title")}>
    <List
      items={[
        <>
          <code>!!wiki cats</code> {t("help.anywhere")}
        </>,
        <>
          <code>!ddb wiki cats</code> {t("help.command")}
        </>,
      ]}
    />
  </Card>
);

export default extension({
  name: "DuckDuckGo !bangs",
  description:
    "Type !! followed by any ddg bang command to trigger them directly from degoog. This WILL route through duckduckgo.",
  isClientExposed: false,
  command: {
    trigger: "ddb",
    aliases: ["dbang"],
    execute: (args, { t }) => {
      if (!args.trim()) return <Help />;
      const address = _address(args);
      return (
        <>
          <meta http-equiv="refresh" content={`0;url=${address}`} />
          <p>
            {t("opening")} <a href={address}>{t("continue")}</a>
          </p>
        </>
      );
    },
  },
  routes: [
    {
      method: "get",
      path: "/go",
      rateLimit: false,
      doc: {
        summary: "Redirect to a DuckDuckGo bang",
        description:
          "Sends a 302 redirect to DuckDuckGo with the bang after !!. Answers 400 when q does not start with !!.",
        query: {
          type: "object",
          properties: {
            q: {
              type: "string",
              example: "!!wiki cats",
              description:
                "The search, starting with !! followed by a DuckDuckGo bang and its terms.",
            },
          },
          required: ["q"],
        },
        response: "redirect",
      },
      handler: (_request, { query: { q = "" } }) =>
        q.trim().startsWith("!!")
          ? Response.redirect(_address(q), 302)
          : new Response("Bad request", { status: 400 }),
    },
  ],
});
