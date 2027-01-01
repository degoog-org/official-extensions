import { Badge, Icon } from "degoog";
import { BOXES, STYLE_NAMES, copyText, seededBoxes, shuffled } from "./swatches.client.js";

const COPIED_MS = 1200;
const USUAL_STYLE = "vibrant";
const TYPING_TAGS = ["INPUT", "TEXTAREA", "SELECT"];

const _isBusy = (target) =>
  target instanceof Element && (TYPING_TAGS.includes(target.tagName) || !!target.closest(".colors-hex"));

export default function Palette(_props, { state, t }) {
  const boxes = state.boxes ?? Array.from({ length: BOXES }, () => ({}));
  const style = state.style ?? USUAL_STYLE;

  const pick = (event) => {
    state.style = event.target.value;
    state.boxes = shuffled(boxes, event.target.value);
  };

  const lock = (event, index) => {
    if (_isBusy(event.target)) return;
    state.boxes = boxes.map((box, i) => (i === index ? { ...box, locked: !box.locked } : box));
  };

  const copy = async (event, index) => {
    const { hex } = boxes[index];
    if (!hex || !(await copyText(event.target, hex))) return;
    state.copied = index;
    setTimeout(() => {
      state.copied = null;
    }, COPIED_MS);
  };

  return (
    <div class="colors-command">
      <div class="colors-toolbar">
        <label class="degoog-select-wrap colors-style-wrap">
          <select class="colors-style degoog-input" aria-label={t("colors-command.style")} onChange={pick}>
            {STYLE_NAMES.map((name) => (
              <option value={name} selected={name === style}>
                {t(`colors-command.${name}`)}
              </option>
            ))}
          </select>
        </label>
        <Badge>{t("colors-command.hint")}</Badge>
      </div>
      <div class="colors-boxes" role="group" aria-label={t("colors-command.palette")}>
        {boxes.map((box, index) => (
          <div
            class={box.locked ? "box locked" : "box"}
            style={box.background && `background-color: ${box.background}`}
            onClick={(event) => lock(event, index)}
          >
            <span class="colors-lock" aria-hidden="true">
              <Icon name="lock" />
            </span>
            <button
              type="button"
              class={state.copied === index ? "colors-hex colors-hex--copied" : "colors-hex"}
              style={box.text && `color: ${box.text}`}
              aria-label={t(state.copied === index ? "colors-command.copied" : "colors-command.copy")}
              onClick={(event) => copy(event, index)}
            >
              {box.hex}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function mount({ seeds }, { state, signal }) {
  state.boxes = shuffled(seededBoxes(seeds), USUAL_STYLE, true);

  const onSpace = (event) => {
    if ((event.key !== " " && event.code !== "Space") || _isBusy(event.target)) return;
    event.preventDefault();
    if (event.type === "keyup") state.boxes = shuffled(state.boxes, state.style ?? USUAL_STYLE);
  };

  document.addEventListener("keydown", onSpace, { capture: true, signal });
  document.addEventListener("keyup", onSpace, { capture: true, signal });
}
