import { mkdir, rename } from "node:fs/promises";
import { dirname } from "node:path";

const _downloads = new Map();

const _save = async ({ name, url, path, sum }, fetch) => {
  if (!url) throw new Error("its version is not known");
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`the host answered ${response.status}`);
  const bytes = await response.bytes();
  if (
    sum &&
    new Bun.CryptoHasher("sha256").update(bytes).digest("hex") !== sum
  ) {
    throw new Error(
      "it does not match its line in Runtime checksums, update or remove that line",
    );
  }
  await mkdir(dirname(path), { recursive: true });
  const unfinished = `${path}.${crypto.randomUUID()}`;
  await Bun.write(unfinished, bytes);
  await rename(unfinished, path);
  console.log(`[voice-search] saved ${name}`);
  return path;
};

export const saveOnce = async (file, fetch) => {
  if (await Bun.file(file.path).exists()) return file.path;
  const running =
    _downloads.get(file.path) ??
    _save(file, fetch).finally(() => _downloads.delete(file.path));
  _downloads.set(file.path, running);
  return running;
};
