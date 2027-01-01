import { Button, Input } from "degoog";
import { askFor } from "./sums.client.js";

const DEBOUNCE_MS = 200;
const KEY_ROWS = [
  ["C", "(", ")", "back"],
  ["7", "8", "9", "/"],
  ["4", "5", "6", "*"],
  ["1", "2", "3", "-"],
  ["0", ".", "^", "+"],
  ["sqrt(", "%", ",", "="],
];
const KEY_LABELS = { "/": "÷", "*": "×", "-": "−", "sqrt(": "√", back: "⌫" };
const FUNCTION_KEYS = ["C", "back"];

const _timers = new WeakMap();

const _backspace = (box) => {
  const end = box.selectionEnd ?? box.value.length;
  const start = box.selectionStart ?? end;
  const cut = start === end ? Math.max(0, start - 1) : start;
  box.value = box.value.slice(0, cut) + box.value.slice(end);
  box.setSelectionRange(cut, cut);
};

const _insert = (box, token) => {
  const start = box.selectionStart ?? box.value.length;
  const end = box.selectionEnd ?? box.value.length;
  box.value = box.value.slice(0, start) + token + box.value.slice(end);
  box.setSelectionRange(start + token.length, start + token.length);
};

export default function Calculator({ expr, result }, { state, el, api }) {
  const shown = state.result ?? result;
  const field = () => el.querySelector(".math-calc-expr");

  const run = async () => {
    const typed = field().value.trim();
    state.result = (typed ? await askFor(api, typed) : null) ?? "";
  };

  const runSoon = () => {
    clearTimeout(_timers.get(el));
    _timers.set(el, setTimeout(run, DEBOUNCE_MS));
  };

  const enter = (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void run();
  };

  const press = (key) => {
    const box = field();
    if (key === "=") {
      void run();
    } else if (key === "C") {
      box.value = "";
      state.result = "";
    } else {
      if (key === "back") _backspace(box);
      else _insert(box, key);
      runSoon();
    }
    box.focus();
  };

  return (
    <div class="math-calc">
      <div class="math-calc-screen">
        <Input
          class="math-calc-expr"
          type="text"
          value={expr}
          spellcheck="false"
          autocomplete="off"
          onInput={runSoon}
          onKeyDown={enter}
        />
        <div class="math-calc-result">{shown ? `= ${shown}` : ""}</div>
      </div>
      <div class="math-calc-keys">
        {KEY_ROWS.map((row) => (
          <div class="math-calc-row">
            {row.map((key) => (
              <Button
                variant={key === "=" ? "primary" : "secondary"}
                class={
                  FUNCTION_KEYS.includes(key)
                    ? "math-calc-key math-calc-fn"
                    : "math-calc-key"
                }
                onClick={() => press(key)}
              >
                {KEY_LABELS[key] ?? key}
              </Button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
