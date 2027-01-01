import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const RANGE_RE = /^bytes=(\d*)-(\d*)$/;
const FILE_HEADERS = {
  "Cache-Control": "public, max-age=31536000, immutable",
  "Accept-Ranges": "bytes",
};

export const CACHE = join(
  process.env.DEGOOG_DATA_DIR || join(process.cwd(), "data"),
  "cache",
  "image-search",
);

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const _downloads = new Map<string, Promise<boolean>>();
const _missing = new Set<string>();

export const forgetMissing = () => _missing.clear();

const _exists = async (path: string) => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

const _save = async (
  url: string,
  dest: string,
  sha256: string | undefined,
  fetch: Fetch,
) => {
  if (await _exists(dest)) return true;
  if (_missing.has(url)) return false;
  await mkdir(dirname(dest), { recursive: true });
  const res = await fetch(url, { redirect: "follow" });
  if (res.status === 404) {
    _missing.add(url);
    return false;
  }
  if (!res.ok)
    throw new Error(`download ${url} failed with HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (
    sha256 &&
    new Bun.CryptoHasher("sha256").update(buf).digest("hex") !== sha256
  ) {
    throw new Error(
      `checksum mismatch for ${url}, update or remove it in Runtime checksums`,
    );
  }
  const tmp = `${dest}.part`;
  await writeFile(tmp, buf);
  await rename(tmp, dest);
  console.log("image-search", `cached ${url}`);
  return true;
};

export const download = (
  url: string,
  dest: string,
  sha256?: string,
  fetch: Fetch = globalThis.fetch,
) => {
  const running =
    _downloads.get(dest) ??
    _save(url, dest, sha256, fetch).finally(() => _downloads.delete(dest));
  _downloads.set(dest, running);
  return running;
};

const _range = (header: string | null, size: number) => {
  const match = RANGE_RE.exec(header ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const [, from, to] = match;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  return { start, end };
};

export const serveFile = (request: Request, path: string, type: string) => {
  const file = Bun.file(path);
  const headers = { ...FILE_HEADERS, "Content-Type": type };
  const range = _range(request.headers.get("range"), file.size);
  if (!range) return new Response(file, { headers });
  if (range.start > range.end)
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${file.size}` },
    });
  return new Response(file.slice(range.start, range.end + 1), {
    status: 206,
    headers: {
      ...headers,
      "Content-Range": `bytes ${range.start}-${range.end}/${file.size}`,
      "Content-Length": String(range.end - range.start + 1),
    },
  });
};
