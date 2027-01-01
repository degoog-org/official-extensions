import { mkdir, readFile, writeFile } from "fs/promises";
import { dirname } from "path";
import { dataFile } from "./data-file.ts";

export interface HistoryEntry {
  id: string;
  entry: string;
  timestamp?: string;
}

const HISTORY_PATH = dataFile("history.json");

let _turn: Promise<unknown> = Promise.resolve();

const _inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const mine = _turn.then(work);
  _turn = mine.catch(() => {});
  return mine;
};

const _parse = (raw: string): HistoryEntry[] | null => {
  if (!raw.trim()) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
};

const _read = async (): Promise<HistoryEntry[] | null> => {
  let entries: HistoryEntry[] | null = null;
  try {
    entries = _parse(await readFile(HISTORY_PATH, "utf-8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
  }
  if (!entries)
    console.warn(
      "[search-history] data/history.json cannot be read, nothing is saved until it is fixed",
    );
  return entries;
};

export const readHistory = (): Promise<HistoryEntry[] | null> => _inTurn(_read);

export const editHistory = (
  edit: (entries: HistoryEntry[]) => boolean,
): Promise<boolean | null> =>
  _inTurn(async () => {
    const entries = await _read();
    if (!entries) return null;
    const changed = edit(entries);
    if (changed) {
      await mkdir(dirname(HISTORY_PATH), { recursive: true });
      await writeFile(HISTORY_PATH, JSON.stringify(entries, null, 2), "utf-8");
    }
    return changed;
  });
