import { join } from "path";

const LOCALES = join(import.meta.dir, "locales");
const LOCALE_BLOCK = "tmdb-slot";
const DEFAULT_REGION = "US";

const MEDIA_KEYWORDS =
  /(?<![\p{L}\p{N}])(movie|film|show|series|cast|actor|actress|director|season|episode|trailer|anime|manga|tv|imdb|tmdb|netflix|hulu|streaming|watch|rating|review|screenplay|box\s?office|filmography|remake|sequel|prequel|dubbed|subbed|ost|soundtrack)(?![\p{L}\p{N}])/iu;

const CAST_PATTERN = /^(.+?)\s+cast\s*$/i;

const NON_MEDIA_PATTERN =
  /^(how\s|what\s(is|are|does|do)\s(a|an|the)?\s?(best\s)?(way|method|difference|meaning|purpose|reason)|why\s|where\s(can|do|is)|when\s(did|does|is|was)|can\si|should\si|how\sto|define\s|weather|recipe|price\sof|buy\s|download\s|install\s|code\s|error\s|fix\s|debug\s|www\.|https?:)/i;

const LATIN_ACCENTS = /(\p{Script=Latin})[\u0300-\u036f]+/gu;

const TITLE_SEPARATORS = /[^\p{L}\p{N}\p{S}'#]+/u;

export const looksLikeTitle = (query: string): boolean => {
  const asked = query.trim();
  return (
    asked.length >= 2 && asked.length <= 80 && !NON_MEDIA_PATTERN.test(asked)
  );
};

const _keywordPattern = (list: string): RegExp | null => {
  const words = list
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((word) =>
      word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"),
    );
  if (!words.length) return null;
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(${words.join("|")})(?![\\p{L}\\p{N}])`,
    "iu",
  );
};

const _readPatterns = async (): Promise<RegExp[]> => {
  const banks = await Promise.all(
    [...new Bun.Glob("*.json").scanSync(LOCALES)].map((file) =>
      Bun.file(join(LOCALES, file)).json(),
    ),
  );
  const lists = banks
    .map((bank) => bank[LOCALE_BLOCK]?.keywords)
    .filter(Boolean);
  return [_keywordPattern(lists.join(",")), MEDIA_KEYWORDS].filter(
    (pattern) => pattern !== null,
  );
};

let _patterns: Promise<RegExp[]> | undefined;

export const readQuery = async (query: string) => {
  const patterns = await (_patterns ??= _readPatterns());
  const asked = query.trim();
  const castOf = asked.match(CAST_PATTERN);
  const term = castOf ? castOf[1].trim() : asked;
  const stripped = patterns
    .reduce(
      (left, pattern) =>
        left.replace(new RegExp(pattern.source, `${pattern.flags}g`), ""),
      term,
    )
    .replace(/\s{2,}/g, " ")
    .trim();

  return {
    wantsCast: !!castOf,
    term: stripped || term,
    isAboutMedia:
      patterns.some((pattern) => pattern.test(query)) ||
      CAST_PATTERN.test(query),
  };
};

const _normalised = (text: string): string =>
  (text || "")
    .normalize("NFD")
    .replace(LATIN_ACCENTS, "$1")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .trim();

export const similarity = (query: string, title: string): number => {
  const asked = _normalised(query);
  const found = _normalised(title);
  if (!found) return 0;
  if (found === asked) return 1;
  const askedWords = asked.split(TITLE_SEPARATORS).filter(Boolean);
  const foundWords = found.split(TITLE_SEPARATORS).filter(Boolean);
  if (!askedWords.length || !foundWords.length) return 0;
  if (askedWords.join(" ") === foundWords.join(" ")) return 1;
  const startsWith = (words: string[], prefix: string[]) =>
    prefix.every((word, i) => words[i] === word);
  if (startsWith(foundWords, askedWords) || startsWith(askedWords, foundWords))
    return 0.9;
  const shared = [...new Set(askedWords)].filter((word) =>
    foundWords.includes(word),
  ).length;
  return Math.min(shared / Math.max(askedWords.length, foundWords.length), 0.9);
};

export const isConfident = (
  query: string,
  title: string,
  popularity: number,
  { isAboutMedia, onlyExact }: { isAboutMedia: boolean; onlyExact: boolean },
): boolean => {
  const alike = similarity(query, title);
  if (alike >= 1 && popularity >= 5) return true;
  if (!onlyExact && alike >= 0.9 && popularity >= 15) return true;
  if (!onlyExact && alike >= 0.7 && popularity >= 40) return true;
  if (isAboutMedia && alike >= 0.9) return true;
  return isAboutMedia && alike >= 0.7 && popularity >= 10;
};

const _homeOf = (lang: string | null): string | undefined =>
  lang ? new Intl.Locale(lang).maximize().region : undefined;

export const readLocale = (locale?: string) => {
  const parts = String(locale || "").match(/^([a-z]{2})(?:[-_]([a-z]{2}))?$/i);
  const lang =
    parts && parts[1].toLowerCase() !== "en" ? parts[1].toLowerCase() : null;
  return {
    lang,
    region: parts?.[2]?.toUpperCase() || _homeOf(lang) || DEFAULT_REGION,
  };
};
