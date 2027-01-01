const BANG = /^!\S+$/;
const NOT_IN_WORD = /[^\p{L}\p{N}'-]/gu;
const TRAILING_MARKS = /[\s.,!?;:]+$/;

const _wordsIn = (text) => text.split(/\s+/).filter(Boolean);
const _plain = (word) => word.toLowerCase().replace(NOT_IN_WORD, "");

export const joined = (...parts) =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");

export const leadingBangs = (typed) => {
  const words = _wordsIn(typed);
  const end = words.findIndex((word) => !BANG.test(word));
  return words.slice(0, end < 0 ? words.length : end).join(" ");
};

export const withoutTrigger = (said, triggerWord) => {
  const trigger = triggerWord.split(" ");
  const words = _wordsIn(said).filter(_plain);
  const isAtEnd =
    words.slice(-trigger.length).map(_plain).join(" ") === triggerWord;
  if (!isAtEnd || words.length <= trigger.length) return null;
  return words.slice(0, -trigger.length).join(" ").replace(TRAILING_MARKS, "");
};
