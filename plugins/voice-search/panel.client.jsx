import { Button } from "degoog";
import { drawWave } from "./wave.client.js";

const CLOSE_MS = 220;
const TOAST_MS = 3500;

const _classes = (name, more, isOn) =>
  isOn ? `${name} ${name}--${more}` : name;

const _shownAs = (element, color) => {
  element.style.color = color;
  return getComputedStyle(element).color;
};

const Toast = ({ problem }, { t }) => (
  <div class="voice-toast" role="status">
    <p>{t(`script.${problem}`)}</p>
  </div>
);

export default function Panel({ triggerWord, onStop }, { state, t }) {
  const [before, after = ""] = t("script.hint").split("{word}");
  return (
    <div class={_classes("voice-panel", "closing", state.isClosing)}>
      <canvas class="voice-wave" />
      <p class="voice-said">
        {state.said}{" "}
        <span class={_classes("voice-guess", "status", !state.guess)}>
          {state.guess || state.status}
        </span>
      </p>
      <p class="voice-footer">
        <span>
          {before}
          <strong>"{triggerWord}"</strong>
          {after}
        </span>
        <Button onClick={onStop}>{t("script.stop")}</Button>
      </p>
    </div>
  );
}

export const mount = ({ colors, loudness }, { el }) => {
  const canvas = el.querySelector(".voice-wave");
  return drawWave(
    canvas,
    colors.map((color) => _shownAs(canvas, color)),
    loudness,
  );
};

export const showToast = ({ show }, problem) => {
  const toast = show(<Toast problem={problem} />);
  setTimeout(toast.remove, TOAST_MS);
};

export const openPanel = ({ show }, bar, props) => {
  const panel = show(<Panel {...props} />, bar);
  return {
    say: (words) => Object.assign(panel.state, words),
    close: () => {
      panel.state.isClosing = true;
      setTimeout(panel.remove, CLOSE_MS);
    },
  };
};
