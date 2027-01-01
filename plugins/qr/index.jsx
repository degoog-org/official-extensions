import { extension } from "degoog";

const QR_API = "https://api.qrserver.com/v1/create-qr-code/";
const SIZE = 256;

const _extractUrl = (args) => {
  const urlMatch = args.match(/https?:\/\/[^\s]+/);
  if (urlMatch) return urlMatch[0].replace(/[.,;:!?)]+$/, "");
  return `https://${args}`;
};

const _validUrl = (url) => {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

const Usage = ({ spoken }, { t }) => (
  <>
    <p>
      {t("usage.label")} <code>!qr &lt;url&gt;</code>
    </p>
    <p>
      {t("usage.example")} <code>!qr https://example.com</code>
      {spoken && ` ${t("usage.or")} "qr code for https://example.com"`}
    </p>
  </>
);

const Code = ({ url }, { t, apiBase }) => (
  <figure>
    <img
      src={`${apiBase}/qr?url=${encodeURIComponent(url)}`}
      alt={t("alt")}
      width={SIZE}
      height={SIZE}
    />
    <figcaption dir="ltr">{url}</figcaption>
  </figure>
);

export default extension({
  name: "QR Code",
  description: "Generate a QR code for a URL.",
  isClientExposed: false,
  command: {
    trigger: "qr",
    aliases: ["qrcode"],
    naturalLanguagePhrases: ["qr code for", "qrcode for", "generate qr for"],
    execute: (args) => {
      const typed = args.trim();
      if (!typed) return <Usage spoken />;
      const url = _extractUrl(typed);
      return _validUrl(url) ? <Code url={url} /> : <Usage />;
    },
  },
  routes: [
    {
      method: "get",
      path: "/qr",
      rateLimit: false,
      doc: {
        summary: "api.qr.summary",
        description: "api.qr.description",
        query: {
          type: "object",
          properties: {
            url: {
              type: "string",
              format: "uri",
              example: "https://example.com",
              description: "api.qr.url",
            },
          },
          required: ["url"],
        },
        response: "image",
      },
      handler: async (_request, ctx) => {
        const url = ctx.query.url ?? "";
        if (!_validUrl(url))
          return new Response("Invalid URL", { status: 400 });
        const res = await ctx.fetch(
          `${QR_API}?size=${SIZE}x${SIZE}&data=${encodeURIComponent(url)}`,
        );
        if (!res.ok) return new Response("QR fetch failed", { status: 502 });
        return new Response(res.body, {
          status: 200,
          headers: {
            "Content-Type": res.headers.get("Content-Type") ?? "image/png",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  ],
});
