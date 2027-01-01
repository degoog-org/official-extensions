import { Badge, Button, Icon, Select } from "degoog";
import {
  BOXES,
  STYLE_NAMES,
  seededBoxes,
  shuffled,
} from "./swatches.client.js";

const USUAL_STYLE = "vibrant";
const TYPING_TAGS = ["INPUT", "TEXTAREA", "SELECT"];

const _isBusy = (target) =>
  target instanceof Element &&
  (TYPING_TAGS.includes(target.tagName) || !!target.closest(".colors-hex"));

export default function Palette(_props, { state, t }) {
  const boxes = state.boxes ?? Array.from({ length: BOXES }, () => ({}));
  const style = state.style ?? USUAL_STYLE;

  const pick = (event) => {
    state.style = event.target.value;
    state.boxes = shuffled(boxes, event.target.value);
  };

  const lock = (event, index) => {
    if (_isBusy(event.target)) return;
    state.boxes = boxes.map((box, i) =>
      i === index ? { ...box, locked: !box.locked } : box,
    );
  };

  return (
    <div class="colors-command">
      <div class="colors-toolbar">
        <Select
          class="colors-style"
          wrapClass="colors-style-wrap"
          aria-label={t("colors-command.style")}
          onChange={pick}
        >
          {STYLE_NAMES.map((name) => (
            <option value={name} selected={name === style}>
              {t(`colors-command.${name}`)}
            </option>
          ))}
        </Select>
        <Badge>{t("colors-command.hint")}</Badge>
      </div>
      <div
        class="colors-boxes"
        role="group"
        aria-label={t("colors-command.palette")}
      >
        {boxes.map((box, index) => (
          <div
            class={box.locked ? "box locked" : "box"}
            style={box.background && `background-color: ${box.background}`}
            onClick={(event) => lock(event, index)}
          >
            <span class="colors-lock" aria-hidden="true">
              <Icon name="lock" />
            </span>
            <Button
              variant="link"
              class="colors-hex"
              copy={box.hex}
              style={box.text && `color: ${box.text}`}
              aria-label={t("colors-command.copy")}
            >
              {box.hex}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function mount({ seeds }, { state, signal }) {
  state.boxes = shuffled(seededBoxes(seeds), USUAL_STYLE, true);

  const onSpace = (event) => {
    if ((event.key !== " " && event.code !== "Space") || _isBusy(event.target))
      return;
    event.preventDefault();
    if (event.type === "keyup")
      state.boxes = shuffled(state.boxes, state.style ?? USUAL_STYLE);
  };

  document.addEventListener("keydown", onSpace, { capture: true, signal });
  document.addEventListener("keyup", onSpace, { capture: true, signal });
}
