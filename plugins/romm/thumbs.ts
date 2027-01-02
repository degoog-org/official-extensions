const TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 250;
const MAX_BYTES = 5 * 1024 * 1024;
const ID = /^[0-9a-f-]{36}$/i;

const _covers = new Map();

const _isStale = (cover) => Date.now() - cover.at > TTL_MS;

const _prune = () => {
  for (const [id, cover] of _covers) {
    if (_covers.size <= MAX_ENTRIES && !_isStale(cover)) break;
    _covers.delete(id);
  }
};

export const keepCover = async (fetch, address, init) => {
  try {
    const response = await fetch(address, init);
    if (!response.ok) return "";
    const type =
      response.headers.get("content-type")?.split(";")[0]?.trim() ||
      "image/jpeg";
    const body = await response.arrayBuffer();
    if (!body.byteLength || body.byteLength > MAX_BYTES) return "";
    const id = crypto.randomUUID();
    _covers.set(id, { body, type, at: Date.now() });
    _prune();
    return id;
  } catch {
    return "";
  }
};

export const thumbRoute = {
  method: "get",
  path: "/thumb",
  rateLimit: false,
  doc: {
    summary: "api.thumb.summary",
    description: "api.thumb.description",
    query: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid", description: "api.thumb.id" },
      },
      required: ["id"],
    },
    response: "image",
  },
  handler: async (_request, ctx) => {
    const { id } = ctx.query;
    if (!id || !ID.test(id)) return new Response(null, { status: 400 });
    const cover = _covers.get(id);
    if (!cover || _isStale(cover)) return new Response(null, { status: 404 });
    return new Response(cover.body, {
      status: 200,
      headers: {
        "Content-Type": cover.type,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
