import { copyFileSync, existsSync, mkdirSync, renameSync } from "fs";
import { dirname, join, resolve } from "path";

const _copy = (from: string, to: string): void => {
  const unfinished = `${to}.copying`;
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, unfinished);
  renameSync(unfinished, to);
};

export const dataFile = (name: string): string => {
  const before = join(process.cwd(), "data", name);
  const file = resolve(process.env.DEGOOG_DATA_DIR || "data", name);
  if (existsSync(file) || !existsSync(before)) return file;
  try {
    _copy(before, file);
    console.warn(
      `${before} was copied to ${file}. This degoog doesn't use the old file anymore, you can delete it if no other degoog does`,
    );
    return file;
  } catch (err) {
    const { code } = err as NodeJS.ErrnoException;
    console.warn(`${before} could not be copied to ${file}: ${code}`);
    return existsSync(file) ? file : before;
  }
};
