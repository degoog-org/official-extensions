import { extension } from "degoog";
import Calculator from "./calculator.client.jsx";
import { HAS_DIGIT } from "./sums.client.js";

const MATHJS_API = "https://api.mathjs.org/v4/";
const MAX_EXPR_LEN = 120;
const MATH_TOKEN =
  /\b(?:sqrt|cbrt|nthroot|abs|sign|sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|log|log10|log2|ln|exp|round|floor|ceil|pow|mod|gcd|lcm|factorial|pi|tau|phi|e)\b/g;
const OPERATOR = /[+\-*/^%]/;
const NON_FUNC_LEFTOVER = /^[0-9\s+\-*/.^(),%]*$/;

let _enabled = true;

const _sanitize = (expr) =>
  expr
    .trim()
    .toLowerCase()
    .replace(/[[{]/g, "(")
    .replace(/[\]}]/g, ")")
    .replace(/√/g, "sqrt(")
    .replace(/root\(/g, "sqrt(");

const _expressionOf = (query) => {
  const equals = query.indexOf("=");
  return (equals >= 0 ? query.slice(0, equals) : query).trim();
};

const _prettyNum = (text) => {
  const number = Number(text);
  if (Number.isNaN(number) || !text.trim()) return text;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(
    number,
  );
};

const _evaluate = async (expr, ctx) => {
  const res = await ctx.fetch(
    `${MATHJS_API}?expr=${encodeURIComponent(_sanitize(expr))}`,
  );
  if (!res.ok) return { ok: false, result: "" };
  const raw = (await res.text()).trim();
  return { ok: true, result: _prettyNum(raw), raw };
};

const _unreachable = (err) =>
  console.warn(
    `[math-slot] mathjs could not be reached: ${err.code ?? err.name}`,
  );

export default extension({
  name: "Math",
  description:
    "Evaluates math expressions straight in the search bar and shows an interactive calculator.",
  isClientExposed: false,
  settingsSchema: [
    { key: "enabled", label: "Enabled", type: "toggle", default: true },
  ],
  configure: (settings) => {
    _enabled = settings.enabled !== "false";
  },
  slot: {
    position: "at-a-glance",
    supportsNojs: false,
    trigger: (query) => {
      const q = query.trim();
      if (!_enabled || !q || q.length > MAX_EXPR_LEN) return false;
      const expr = _sanitize(_expressionOf(q));
      if (!HAS_DIGIT.test(expr)) return false;
      const leftover = expr.replace(MATH_TOKEN, " ");
      return (
        NON_FUNC_LEFTOVER.test(leftover) &&
        (leftover !== expr || OPERATOR.test(leftover))
      );
    },
    execute: async (query, ctx) => {
      const expr = _expressionOf(query.trim());
      const { result } = await _evaluate(expr, ctx).catch((err) => {
        _unreachable(err);
        return { result: "" };
      });
      return <Calculator expr={expr} result={result} />;
    },
  },
  routes: [
    {
      method: "get",
      path: "/eval",
      doc: {
        summary: "math-slot.api.eval.summary",
        description: "math-slot.api.eval.description",
        query: {
          type: "object",
          properties: {
            expr: {
              type: "string",
              example: "sqrt(16) + 2^3",
              description: "math-slot.api.eval.expr",
            },
          },
          required: ["expr"],
        },
        response: "json",
        responseSchema: {
          type: "object",
          properties: {
            ok: { type: "boolean" },
            result: {
              type: "string",
              description: "math-slot.api.eval.result",
            },
            raw: { type: "string", description: "math-slot.api.eval.raw" },
            error: {
              type: "string",
              enum: ["empty", "too-long", "eval-failed"],
            },
          },
        },
      },
      handler: async (_request, ctx) => {
        const expr = ctx.query.expr || "";
        if (!expr.trim())
          return Response.json({ ok: false, error: "empty" }, { status: 400 });
        if (expr.length > MAX_EXPR_LEN)
          return Response.json(
            { ok: false, error: "too-long" },
            { status: 400 },
          );
        try {
          return Response.json(await _evaluate(expr, ctx));
        } catch (err) {
          _unreachable(err);
          return Response.json(
            { ok: false, error: "eval-failed" },
            { status: 502 },
          );
        }
      },
    },
  ],
});
