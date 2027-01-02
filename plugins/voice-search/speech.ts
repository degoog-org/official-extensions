import { join } from "node:path";
import { saveOnce } from "./downloads.ts";
import { DEVICES, DTYPES, FIELDS, MODEL, REVISION } from "./fields.ts";

const TRANSFORMERS = "@huggingface/transformers";
const ORT = "onnxruntime-web";
const TRANSFORMERS_FILE = "transformers.min.js";
export const ORT_FILES = ["", ".jsep", ".jspi", ".asyncify"].flatMap((build) =>
  ["mjs", "wasm"].map((ending) => `ort-wasm-simd-threaded${build}.${ending}`),
);
export const RUNTIME_FILES = [TRANSFORMERS_FILE, ...ORT_FILES];

const PARTS = ["encoder_model", "decoder_model_merged"];
const SUFFIXES = { fp32: "", q8: "_quantized" };
const MODEL_TEXTS = [
  "config.json",
  "generation_config.json",
  "preprocessor_config.json",
  "tokenizer.json",
  "tokenizer_config.json",
];

const LATEST = "main";
const LOOKUP_MS = 10_000;
const REPO = /^(?!\.)[\w.-]+\/(?!\.)[\w.-]+$/;
const REVISION_NAME = /^(?!\.)[\w.-]{1,64}$/;
const VERSION = /^(?!\.)[\w.+-]{1,64}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const MODEL_TEXT = /^(onnx\/)?[\w.-]+\.(json|txt)$/;
const CACHE = join(
  process.env.DEGOOG_DATA_DIR || join(process.cwd(), "data"),
  "cache",
  "voice-search",
);

const _usual = (key) => FIELDS.find((field) => field.key === key).default;
const _matching = (text, pattern, otherwise) =>
  pattern.test(text?.trim() ?? "") ? text.trim() : otherwise;
const _host = (address, key) =>
  (address?.trim() || _usual(key)).replace(/\/+$/, "");
const _oneOf = (value, allowed, otherwise) =>
  allowed.includes(value) ? value : otherwise;

const _checksums = (lines = "") =>
  new Map(
    lines
      .toLowerCase()
      .split("\n")
      .map((line) => line.trim().split(/\s+/))
      .filter(
        ([name, sum]) => RUNTIME_FILES.includes(name) && SHA256.test(sum),
      ),
  );

const _dtypes = (settings, device) =>
  Object.fromEntries(
    PARTS.map((part, i) => {
      const key = `${device}${["Encoder", "Decoder"][i]}Dtype`;
      return [part, _oneOf(settings[key], DTYPES, _usual(key))];
    }),
  );

const _onnxFiles = (dtypes) =>
  Object.entries(dtypes).map(
    ([part, dtype]) => `onnx/${part}${SUFFIXES[dtype] ?? `_${dtype}`}.onnx`,
  );

const _wanted = (settings) => {
  const repo = _matching(settings.model, REPO, MODEL);
  const revision = _matching(settings.revision, REVISION_NAME, LATEST);
  const device = _oneOf(settings.device, DEVICES, DEVICES[0]);
  const gpuDtype = _dtypes(settings, "gpu");
  const wasmDtype = _dtypes(settings, "wasm");
  return {
    repo,
    revision: repo !== MODEL && revision === REVISION ? LATEST : revision,
    device,
    gpuDtype,
    wasmDtype,
    modelHost: _host(settings.modelHost, "modelHost"),
    runtimeHost: _host(settings.runtimeHost, "runtimeHost"),
    transformers: _matching(
      settings.transformersVersion,
      VERSION,
      _usual("transformersVersion"),
    ),
    ort: _matching(settings.ortVersion, VERSION, ""),
    checksums: _checksums(settings.checksums),
    onnx: [
      ...new Set([
        ...(device === "wasm" ? [] : _onnxFiles(gpuDtype)),
        ...(device === "webgpu" ? [] : _onnxFiles(wasmDtype)),
      ]),
    ],
  };
};

const _reason = ({ code, message }) => code ?? message;
const _tell = (what, err) =>
  console.warn(`[voice-search] ${what}: ${_reason(err)}`);

const _commit = async ({ modelHost, repo }, revision, fetch) => {
  const response = await fetch(
    `${modelHost}/api/models/${repo}/revision/${revision}`,
    {
      signal: AbortSignal.timeout(LOOKUP_MS),
    },
  );
  if (response.status === 404) return null;
  if (!response.ok)
    throw new Error(`the model host answered ${response.status}`);
  const { sha } = await response.json();
  return _matching(sha, REVISION_NAME, revision);
};

const _resolveRevision = async (wanted, fetch) => {
  const { repo, revision } = wanted;
  try {
    const commit = await _commit(wanted, revision, fetch);
    if (commit || revision === LATEST) return commit ?? LATEST;
    console.warn(
      `[voice-search] ${repo} has no revision ${revision}, using the latest commit on ${LATEST}`,
    );
    return (await _commit(wanted, LATEST, fetch)) ?? LATEST;
  } catch (err) {
    _tell(`could not look up ${repo} at ${revision}`, err);
    return revision;
  }
};

const _resolveOrt = async ({ ort, runtimeHost, transformers }, fetch) => {
  if (ort) return ort;
  try {
    const response = await fetch(
      `${runtimeHost}/${TRANSFORMERS}@${transformers}/package.json`,
      {
        signal: AbortSignal.timeout(LOOKUP_MS),
      },
    );
    if (!response.ok)
      throw new Error(`the runtime host answered ${response.status}`);
    return _matching((await response.json()).dependencies?.[ORT], VERSION, "");
  } catch (err) {
    _tell(`could not look up the version of ${ORT}`, err);
    return "";
  }
};

const _runtimeFile = ({ runtimeHost, transformers, ort, checksums }, name) => {
  const isOrt = name !== TRANSFORMERS_FILE;
  const source = isOrt ? `${ORT}@${ort}` : `${TRANSFORMERS}@${transformers}`;
  return {
    name,
    url: isOrt && !ort ? "" : `${runtimeHost}/${source}/dist/${name}`,
    path: join(CACHE, "runtime", source, name),
    sum: checksums.get(name),
  };
};

const _modelFile = ({ modelHost, repo, revision }, name) => ({
  name,
  url: `${modelHost}/${repo}/resolve/${revision}/${name}`,
  path: join(CACHE, "models", repo, revision, name),
});

const _isOnnxOf = ({ onnx }, name) =>
  onnx.some((file) => name === file || name.startsWith(`${file}_data`));

const NO_STORE = { "Cache-Control": "no-store" };
const KEEP = "public, max-age=31536000, immutable";

const _refuse = (error, status) =>
  Response.json({ error }, { status, headers: NO_STORE });
const _unknown = () => _refuse("Unknown file", 404);

const _serve = async (file, type, fetch) => {
  try {
    const path = await saveOnce(file, fetch);
    if (!path) return _refuse("Not found", 404);
    return new Response(Bun.file(path), {
      headers: { "Content-Type": type, "Cache-Control": KEEP },
    });
  } catch (err) {
    _tell(`${file.name} could not be downloaded`, err);
    return _refuse("File unavailable", 502);
  }
};

let _ready;

export const speech = () => _ready;

export const serveRuntime = async (name, { fetch }) => {
  if (!RUNTIME_FILES.includes(name)) return _unknown();
  const type = name.endsWith(".wasm") ? "application/wasm" : "text/javascript";
  return _serve(_runtimeFile(await _ready, name), type, fetch);
};

export const serveModel = async (name = "", { fetch }) => {
  const chosen = await _ready;
  if (!MODEL_TEXT.test(name) && !_isOnnxOf(chosen, name)) return _unknown();
  const type = name.endsWith(".json")
    ? "application/json"
    : "application/octet-stream";
  return _serve(_modelFile(chosen, name), type, fetch);
};

async function _downloadAhead(chosen, fetch) {
  const files = [
    ...RUNTIME_FILES.map((name) => _runtimeFile(chosen, name)),
    ...[...MODEL_TEXTS, ...chosen.onnx].map((name) => _modelFile(chosen, name)),
  ];
  for (const file of files) {
    await saveOnce(file, fetch).catch((err) =>
      _tell(`${file.name} could not be downloaded ahead`, err),
    );
  }
}

const _resolve = async (wanted, fetch) => {
  const [revision, ort] = await Promise.all([
    _resolveRevision(wanted, fetch),
    _resolveOrt(wanted, fetch),
  ]);
  return { ...wanted, revision, ort };
};

export function prepareSpeech(settings, fetch) {
  _ready = _resolve(_wanted(settings), fetch);
  void _ready.then((chosen) => _downloadAhead(chosen, fetch));
}

export const findModels = async (modelHost, fetch, signal) => {
  const response = await fetch(
    `${_host(modelHost, "modelHost")}/api/models?search=whisper&filter=transformers.js&sort=downloads&limit=40`,
    { signal },
  );
  if (!response.ok)
    throw new Error(`the model host answered ${response.status}`);
  const found = await response.json();
  return found.map(({ id }) => id).filter((id) => REPO.test(id));
};
