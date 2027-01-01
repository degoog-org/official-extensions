const CHUNK_MS = 50;
const CHUNKS_BEFORE = 6;
const WARMUP_CHUNKS = 5;
const QUIETEST_SPEECH = 0.006;

export const phraseFinder = (
  { vadThreshold, pauseMs, maxPhraseSeconds },
  { onSpeech, onGrowing, onEnd },
) => {
  let noise = 0;
  let heard = 0;
  let before = [];
  let phrase = null;

  const isSpeech = (loudness) => {
    heard += 1;
    if (heard === 1) noise = loudness;
    return (
      heard > WARMUP_CHUNKS &&
      loudness > Math.max(QUIETEST_SPEECH, noise * vadThreshold)
    );
  };

  const wait = (samples, loudness, isLoud) => {
    before = [...before, samples].slice(-CHUNKS_BEFORE);
    if (!isLoud) {
      const weight = loudness < noise ? 0.3 : 0.01;
      noise += (loudness - noise) * weight;
      return;
    }
    phrase = { chunks: before, speechMs: CHUNK_MS, silentMs: 0 };
    before = [];
    onSpeech();
  };

  const grow = (samples, isLoud) => {
    phrase.chunks.push(samples);
    if (isLoud) {
      phrase.speechMs += CHUNK_MS;
      phrase.silentMs = 0;
      onSpeech();
    } else {
      phrase.silentMs += CHUNK_MS;
    }
    const isTooLong =
      phrase.chunks.length * CHUNK_MS >= maxPhraseSeconds * 1000;
    if (phrase.silentMs < pauseMs && !isTooLong) {
      onGrowing(phrase);
      return;
    }
    const ended = phrase;
    phrase = null;
    onEnd(ended);
  };

  return {
    isSpeaking: () => phrase !== null,
    hear: (samples, loudness) => {
      const isLoud = isSpeech(loudness);
      if (phrase) grow(samples, isLoud);
      else wait(samples, loudness, isLoud);
    },
  };
};
