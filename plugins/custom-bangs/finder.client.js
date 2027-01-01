import { addressOf } from "./address.client.js";

const LEADING = /^!([^ ]*)(?: ([\s\S]*))?$/;
const TRAILING = /^([\s\S]*)\s!(\S+)$/;

const _phrasesOf = (bang) =>
  bang.naturalLanguage
    ? bang.naturalLanguagePhrases
        .split(",")
        .map((phrase) => phrase.trim().toLowerCase())
        .filter(Boolean)
    : [];

export const bangFinder = (bangs) => {
  const byShortcut = new Map(
    bangs.map((bang) => [bang.shortcut.toLowerCase(), bang]),
  );
  const phrases = bangs
    .flatMap((bang) => _phrasesOf(bang).map((phrase) => ({ phrase, bang })))
    .sort((a, b) => b.phrase.length - a.phrase.length);

  const byPhrase = (query) => {
    const typed = query.toLowerCase();
    const found = phrases.find(
      ({ phrase }) => typed === phrase || typed.startsWith(`${phrase} `),
    );
    return found && addressOf(found.bang, query.slice(found.phrase.length));
  };

  const byBang = (shortcut, typed = "") => {
    const bang = byShortcut.get(shortcut?.toLowerCase());
    return bang && addressOf(bang, typed);
  };

  return (searched) => {
    const query = searched.trim();
    const [, first, after] = query.match(LEADING) ?? [];
    const [, before, last] = query.match(TRAILING) ?? [];
    return (
      byPhrase(query) ?? byBang(first, after) ?? byBang(last, before) ?? ""
    );
  };
};
