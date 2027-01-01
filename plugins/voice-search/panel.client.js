import { drawWave } from "./wave.client.js";

const CLOSE_MS = 220;
const TOAST_MS = 3500;

const _element = (tag, className, ...children) => {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
};

const _colorsIn = (bar, colors) => {
  const probe = _element("span", "");
  bar.append(probe);
  const found = colors.map((color) => {
    probe.style.color = color;
    return getComputedStyle(probe).color;
  });
  probe.remove();
  return found;
};

export function showToast(extension, message) {
  const toast = _element("div", "voice-toast", _element("p", "", message));
  toast.dataset.ext = extension;
  toast.role = "status";
  document.body.append(toast);
  setTimeout(() => toast.remove(), TOAST_MS);
}

export const openPanel = ({ bar, extension, words, colors, loudness, onStop }) => {
  const wave = _element("canvas", "voice-wave");
  const said = _element("span", "");
  const guess = _element("span", "voice-guess");
  const [before, after = ""] = words.hint.split("{word}");
  const stop = _element("button", "btn btn--secondary degoog-btn degoog-btn--secondary", words.stop);
  stop.type = "button";
  stop.addEventListener("click", onStop);
  const panel = _element(
    "div",
    "voice-panel",
    wave,
    _element("p", "voice-said", said, " ", guess),
    _element("p", "voice-footer", _element("span", "", before, _element("strong", "", `"${words.trigger}"`), after), stop),
  );
  panel.dataset.ext = extension;
  bar.append(panel);
  const stopWave = drawWave(wave, _colorsIn(bar, colors), loudness);
  return {
    show: (text, guessed, status) => {
      said.textContent = text;
      guess.textContent = guessed || status;
      guess.classList.toggle("voice-guess--status", !guessed);
    },
    close: () => {
      stopWave();
      panel.classList.add("voice-panel--closing");
      setTimeout(() => panel.remove(), CLOSE_MS);
    },
  };
};
