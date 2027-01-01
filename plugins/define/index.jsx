import { Notice, extension, raw } from "degoog";

const API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en";
const MAX_MEANINGS = 5;
const MAX_DEFINITIONS = 3;

const _extractWord = (typed) =>
  typed.replace(/\s+means?$/i, "").trim() || typed.split(/\s+/)[0];

const NotFound = ({ word }, { t }) => (
  <Notice>
    {t("notFoundBefore")} <strong>{word}</strong>.
  </Notice>
);

const Meaning = ({ meaning }) => (
  <div class="meaning">
    {meaning.partOfSpeech && <em>{meaning.partOfSpeech}</em>}
    <ol>
      {(meaning.definitions || []).slice(0, MAX_DEFINITIONS).map((item) => (
        <li>
          {item.definition}
          {item.example && (
            <>
              {" "}
              <small class="example">“{item.example}”</small>
            </>
          )}
        </li>
      ))}
    </ol>
  </div>
);

const Definition = ({ entry, word }) => {
  const phonetic = entry.phonetic || entry.phonetics?.[0]?.text;
  return (
    <div lang="en" dir="ltr">
      <h3>
        {word} {phonetic && <small>{phonetic}</small>}
      </h3>
      {(entry.meanings || []).slice(0, MAX_MEANINGS).map((meaning) => (
        <Meaning meaning={meaning} />
      ))}
    </div>
  );
};

export default extension({
  name: "Define",
  description: "Look up word definitions using the Free Dictionary API.",
  isClientExposed: false,
  command: {
    trigger: "define",
    aliases: ["def", "d", "meaning"],
    naturalLanguagePhrases: [
      "define",
      "what does",
      "meaning of",
      "what is the meaning of",
    ],
    execute: async (args, { t, fetch }) => {
      const word = _extractWord(args.trim());
      if (!word) return <p>{raw(t("usage"))}</p>;
      try {
        const res = await fetch(`${API_BASE}/${encodeURIComponent(word)}`);
        if (res.status === 404) return <NotFound word={word} />;
        if (!res.ok) throw new Error(res.statusText);
        const data = await res.json();
        const entry = Array.isArray(data) ? data[0] : data;
        if (!entry) return <NotFound word={word} />;
        const found = entry.word || word;
        return {
          title: `${t("name")}: ${found}`,
          html: <Definition entry={entry} word={found} />,
        };
      } catch (err) {
        return (
          <Notice variant="error">
            {t("fetchError")} {String(err.message)}
          </Notice>
        );
      }
    },
  },
});
