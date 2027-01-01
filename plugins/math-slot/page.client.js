import { HAS_DIGIT, askFor } from "./sums.client.js";

const SEARCH_BOXES = ["search-input", "results-search-input"];

export default ({ api }) => {
  const filled = new WeakMap();

  const stripResult = (box) => {
    const equals = box.value.indexOf("=");
    if (equals < 0) return;
    const caret = box.selectionStart ?? box.value.length;
    box.value = box.value.slice(0, equals).replace(/\s+$/, "");
    const at = Math.min(caret, box.value.length);
    box.setSelectionRange(at, at);
  };

  const fillIn = async (box) => {
    const typed = box.value;
    if (!typed.endsWith("=")) return;
    const expr = typed.slice(0, -1).trim();
    if (!expr || expr.includes("=") || !HAS_DIGIT.test(expr)) return;
    const result = await askFor(api, expr);
    if (result == null || box.value !== typed) return;
    box.value = `${typed} ${result}`;
    filled.set(box, box.value);
  };

  document.addEventListener("input", ({ target }) => {
    if (!SEARCH_BOXES.includes(target.id)) return;
    const last = filled.get(target);
    filled.delete(target);
    if (last !== undefined && target.value !== last) stripResult(target);
    else void fillIn(target);
  });
};
