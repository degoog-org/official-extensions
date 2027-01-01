import { canListen, openMicrophone } from "./microphone.client.js";
import { phraseFinder } from "./phrases.client.js";
import { openRecognizer } from "./recognizer.client.js";
import { joined, leadingBangs, withoutTrigger } from "./wording.client.js";

const SHORTEST_PHRASE_MS = 250;
const SHORTEST_PREVIEW_MS = 400;
const MODIFIERS = ["Shift", "Control", "Alt", "Meta"];
const MIC_PROBLEMS = { NotAllowedError: "micBlocked", NotFoundError: "noMic" };

function _search(input) {
  if (input.id === "search-input") input.form?.requestSubmit();
  else document.getElementById("results-search-btn")?.click();
}

const _listen = ({
  input,
  button,
  config,
  recognizer,
  say,
  tell,
  openPanel,
  onStop,
}) => {
  const typed = input.value;
  const bangs = leadingBangs(typed);
  const language = (
    config.language ||
    document.documentElement.lang ||
    navigator.language
  )
    .split("-")[0]
    .toLowerCase();
  let said = "";
  let guess = "";
  let level = 0;
  let unanswered = 0;
  let isGuessing = false;
  let lastGuess = 0;
  let silence = 0;
  let isOver = false;
  let closeMicrophone = null;

  const status = () => {
    if (unanswered) return "…";
    if (said) return "";
    if (recognizer.model.isReady) return say("listening");
    const { percent } = recognizer.model;
    return percent === null
      ? say("loading")
      : say("loadingPct", { pct: String(percent) });
  };

  const show = () => {
    panel.say({ said, guess, status: status() });
    input.value = joined(bangs, said, guess);
    input.scrollLeft = input.scrollWidth;
  };

  const stop = ({ keep = Boolean(said) } = {}) => {
    if (isOver) return;
    isOver = true;
    clearTimeout(silence);
    closeMicrophone?.();
    recognizer.listen(null);
    document.removeEventListener("keydown", onKey, true);
    button.ariaPressed = "false";
    panel.close();
    if (!keep) input.value = typed;
    onStop();
  };

  const searchFor = (query) => {
    stop({ keep: true });
    input.value = joined(bangs, query);
    _search(input);
  };

  const waitForSilence = () => {
    clearTimeout(silence);
    if (!config.silenceSeconds) return;
    silence = setTimeout(() => {
      if (phrases.isSpeaking() || unanswered) waitForSilence();
      else if (config.searchOnSilence && said)
        searchFor(withoutTrigger(said, config.triggerWord) ?? said);
      else stop();
    }, config.silenceSeconds * 1000);
  };

  const understand = async ({ chunks, speechMs }) => {
    guess = "";
    if (speechMs < SHORTEST_PHRASE_MS) {
      show();
      return;
    }
    unanswered += 1;
    show();
    const text = await recognizer.transcribe(chunks, { language });
    if (isOver) return;
    unanswered -= 1;
    guess = "";
    said = joined(said, text);
    show();
    waitForSilence();
    const query =
      text && !unanswered && withoutTrigger(said, config.triggerWord);
    if (query) searchFor(query);
  };

  const preview = async ({ chunks, speechMs }) => {
    const isTooSoon =
      performance.now() - lastGuess < config.previewMs ||
      speechMs < SHORTEST_PREVIEW_MS;
    if (
      !config.livePreview ||
      !recognizer.model.isReady ||
      unanswered ||
      isGuessing ||
      isTooSoon
    )
      return;
    lastGuess = performance.now();
    isGuessing = true;
    const text = await recognizer.transcribe(chunks, {
      language,
      isPreview: true,
    });
    isGuessing = false;
    if (isOver || unanswered || !phrases.isSpeaking()) return;
    guess = text;
    show();
  };

  const onKey = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      stop();
    } else if (event.target === input && !MODIFIERS.includes(event.key)) {
      guess = "";
      show();
      stop({ keep: true });
    }
  };

  const phrases = phraseFinder(config, {
    onSpeech: waitForSilence,
    onGrowing: preview,
    onEnd: understand,
  });
  const panel = openPanel(input.closest(".degoog-search-bar"), {
    triggerWord: config.triggerWord,
    colors: config.colors,
    loudness: () => level,
    onStop: () => stop(),
  });
  recognizer.listen({
    onProgress: show,
    onFailure: () => {
      tell("modelFailed");
      stop();
    },
  });
  document.addEventListener("keydown", onKey, true);
  button.ariaPressed = "true";
  show();

  return {
    stop,
    open: async (audio, captureFile) => {
      const close = await openMicrophone(
        audio,
        captureFile,
        ({ samples, loudness }) => {
          if (isOver) return;
          level = Math.min(1, loudness * 8);
          phrases.hear(samples, loudness);
        },
      );
      if (isOver) close();
      else {
        closeMicrophone = close;
        waitForSilence();
      }
    },
  };
};

export const dictation = (ctx) => {
  const recognizer = openRecognizer(ctx);
  const say = (key, vars) => ctx.t(`script.${key}`, vars);
  let asked = null;
  let running = null;
  let isStarting = false;

  const settings = () =>
    (asked ??= ctx.api("config").catch((err) => {
      asked = null;
      throw err;
    }));

  const start = async ({ input, button }) => {
    const panels = import("./panel.client.jsx");
    const tell = async (problem) => (await panels).showToast(ctx, problem);
    if (!canListen()) {
      tell("insecure");
      return;
    }
    const audio = new AudioContext();
    let problem = "unavailable";
    try {
      const config = await settings();
      const { openPanel } = await panels;
      problem = "workerFailed";
      const session = _listen({
        input,
        button,
        config,
        recognizer,
        say,
        tell,
        openPanel: (bar, props) => openPanel(ctx, bar, props),
        onStop: () => {
          running = null;
        },
      });
      running = session;
      recognizer.start(config);
      problem = "micFailed";
      await session.open(audio, ctx.file("capture.client.js"));
    } catch (err) {
      console.error("[voice-search]", err);
      if (audio.state !== "closed") void audio.close();
      tell(MIC_PROBLEMS[err.name] ?? problem);
      running?.stop();
    }
  };

  return async (click) => {
    if (running) {
      running.stop();
      return;
    }
    if (isStarting || !click.input) return;
    isStarting = true;
    await start(click);
    isStarting = false;
  };
};
