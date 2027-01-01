import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  AUTO,
  DEFAULTS,
  DTYPE_SUFFIX,
  REPO_RE,
  REV_RE,
  VERSION_RE,
  type Settings,
} from "./fields.ts";
import { CACHE, download, forgetMissing, serveFile } from "./files.ts";

const LOG = "image-search";
const TRANSFORMERS_PKG = "@huggingface/transformers";
const ORT_PKG = "onnxruntime-web";
const TRANSFORMERS_FILE = "transformers.min.js";
export const ORT_FILES = [
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.jspi.mjs",
  "ort-wasm-simd-threaded.jspi.wasm",
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
];
export const RUNTIME_NAMES = [TRANSFORMERS_FILE, ...ORT_FILES];

const SHA_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
const MODEL_FILE_RE = /^(onnx\/)?[\w.-]+\.(json|txt|onnx|onnx_data)$/;
const MODEL_CONFIG_FILES = [
  "config.json",
  "preprocessor_config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "special_tokens_map.json",
];
const LOOKUP_MS = 10000;

type Send = (url: string, init?: RequestInit) => Promise<Response>;

const _model = { repo: DEFAULTS.rankModel, revision: DEFAULTS.rankRevision };
let _settings: Settings;
let _send: Send;
let _ortVersion = "";
let _checksums = new Map<string, string>();
let _ready: Promise<void> = Promise.resolve();

const _refuse = (error: string, status: number) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );

const _reason = (err: { code?: string; message?: string }) =>
  err.code ?? err.message;

const _parseChecksums = (list: string) => {
  const map = new Map<string, string>();
  for (const line of list.split(/\r?\n/)) {
    const [name, sha] = line.trim().split(/\s+/);
    if (RUNTIME_NAMES.includes(name) && SHA_RE.test(sha?.toLowerCase() ?? ""))
      map.set(name, sha.toLowerCase());
  }
  return map;
};

const _lookup = async (repo: string, revision: string) => {
  const res = await _send(
    `${_settings.modelHost}/api/models/${repo}/revision/${encodeURIComponent(revision)}`,
    {
      signal: AbortSignal.timeout(LOOKUP_MS),
    },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const sha = (await res.json())?.sha;
  return typeof sha === "string" && REV_RE.test(sha) ? sha : revision;
};

const _resolveRevision = async (repo: string, revision: string) => {
  if (COMMIT_RE.test(revision)) return revision;
  try {
    const sha = await _lookup(repo, revision);
    if (sha) return sha;
    if (revision !== "main") {
      console.warn(
        LOG,
        `${repo} has no revision ${revision}, using the latest commit on main`,
      );
      return (await _lookup(repo, "main")) ?? "main";
    }
  } catch (err) {
    console.warn(
      LOG,
      `could not resolve ${repo}@${revision}`,
      _reason(err as Error),
    );
  }
  return revision;
};

const _ortPin = () =>
  join(
    CACHE,
    "runtime",
    `${TRANSFORMERS_PKG}@${_settings.transformersVersion}`,
    "ort-version",
  );

const _readOrtPin = async () => {
  try {
    const version = (await readFile(_ortPin(), "utf8")).trim();
    return VERSION_RE.test(version) ? version : "";
  } catch {
    return "";
  }
};

const _fetchOrt = async () => {
  try {
    const res = await _send(
      `${_settings.runtimeHost}/${TRANSFORMERS_PKG}@${_settings.transformersVersion}/package.json`,
      { signal: AbortSignal.timeout(LOOKUP_MS) },
    );
    const version = res.ok
      ? (await res.json())?.dependencies?.[ORT_PKG]
      : undefined;
    if (typeof version === "string" && VERSION_RE.test(version)) return version;
  } catch (err) {
    console.warn(
      LOG,
      "could not read the onnxruntime-web version",
      _reason(err as Error),
    );
  }
  return "";
};

const _resolveOrt = async () => {
  if (_settings.ortVersion) return _settings.ortVersion;
  const pinned = await _readOrtPin();
  if (pinned) return pinned;
  const version = await _fetchOrt();
  if (!version) return "";
  try {
    await mkdir(dirname(_ortPin()), { recursive: true });
    await writeFile(_ortPin(), version);
  } catch (err) {
    console.warn(
      LOG,
      "could not save the onnxruntime-web version",
      _reason(err as Error),
    );
  }
  return version;
};

const _runtimeSource = (name: string) => {
  const isOrt = name !== TRANSFORMERS_FILE;
  if (isOrt && !_ortVersion) return null;
  const pkg = isOrt
    ? `${ORT_PKG}@${_ortVersion}`
    : `${TRANSFORMERS_PKG}@${_settings.transformersVersion}`;
  return { pkg, url: `${_settings.runtimeHost}/${pkg}/dist/${name}` };
};

const _fetchRuntime = async (name: string) => {
  await _ready;
  const source = _runtimeSource(name);
  if (!source) throw new Error(`no ${ORT_PKG} version to download ${name}`);
  const dest = join(CACHE, "runtime", source.pkg, name);
  await download(source.url, dest, _checksums.get(name), _send);
  return dest;
};

export const runtimeFile = async (request: Request, name: string) => {
  if (!RUNTIME_NAMES.includes(name)) return _refuse("Unknown file", 404);
  let dest = "";
  try {
    dest = await _fetchRuntime(name);
  } catch (err) {
    console.error(LOG, _reason(err as Error));
    return _refuse("Runtime unavailable", 502);
  }
  return serveFile(
    request,
    dest,
    name.endsWith(".wasm") ? "application/wasm" : "text/javascript",
  );
};

const _modelPath = (repo: string, revision: string, name: string) =>
  join(CACHE, "models", repo, revision, name);

const _modelUrl = (repo: string, revision: string, name: string) =>
  `${_settings.modelHost}/${repo}/resolve/${revision}/${name}`;

const _isStale = (query: Record<string, string>) =>
  (query.m !== undefined && query.m !== _model.repo) ||
  (query.r !== undefined && query.r !== _model.revision);

export const modelFile = async (
  request: Request,
  query: Record<string, string>,
) => {
  const name = query.f ?? "";
  if (!MODEL_FILE_RE.test(name)) return _refuse("Unknown file", 404);
  await _ready;
  if (_isStale(query))
    return _refuse("The ranking model changed, reload the page", 409);
  const { repo, revision } = _model;
  const dest = _modelPath(repo, revision, name);
  try {
    if (
      !(await download(_modelUrl(repo, revision, name), dest, undefined, _send))
    )
      return _refuse("Not found", 404);
  } catch (err) {
    console.warn(LOG, _reason(err as Error));
    return _refuse("Model file unavailable", 502);
  }
  return serveFile(
    request,
    dest,
    name.endsWith(".json") ? "application/json" : "application/octet-stream",
  );
};

const _warmModelFiles = () => {
  const dtypes = {
    [AUTO]: [_settings.gpuDtype, _settings.wasmDtype],
    webgpu: [_settings.gpuDtype],
    wasm: [_settings.wasmDtype],
  }[_settings.device]!;
  const suffixes = [
    ...new Set(
      dtypes.map((dtype) => DTYPE_SUFFIX[dtype as keyof typeof DTYPE_SUFFIX]),
    ),
  ];
  return [
    ...MODEL_CONFIG_FILES,
    ...suffixes.map((suffix) => `onnx/vision_model${suffix}.onnx`),
    ...suffixes.map((suffix) => `onnx/text_model${suffix}.onnx`),
  ];
};

const _warm = async () => {
  const { repo, revision } = _model;
  const ahead = (name: string, work: () => Promise<unknown>) =>
    work().catch((err: Error) =>
      console.warn(LOG, `prefetch of ${name} failed`, _reason(err)),
    );
  for (const name of RUNTIME_NAMES)
    await ahead(name, () => _fetchRuntime(name));
  for (const name of _warmModelFiles()) {
    await ahead(name, () =>
      download(
        _modelUrl(repo, revision, name),
        _modelPath(repo, revision, name),
        undefined,
        _send,
      ),
    );
  }
};

export const prepareRanking = (settings: Settings, send: Send) => {
  _settings = settings;
  _send = send;
  _checksums = _parseChecksums(settings.checksums);
  forgetMissing();
  const repo = REPO_RE.test(settings.rankModel)
    ? settings.rankModel
    : DEFAULTS.rankModel;
  const isPinnedElsewhere =
    repo !== DEFAULTS.rankModel &&
    settings.rankRevision === DEFAULTS.rankRevision;
  const wanted =
    settings.rankRevision &&
    REV_RE.test(settings.rankRevision) &&
    !isPinnedElsewhere
      ? settings.rankRevision
      : "main";
  _model.repo = repo;
  _model.revision = wanted;
  _ready = (async () => {
    const [revision, ort] = await Promise.all([
      _resolveRevision(repo, wanted),
      _resolveOrt(),
    ]);
    if (_model.repo === repo) _model.revision = revision;
    _ortVersion = ort;
    console.log(
      LOG,
      `ranking with ${repo}@${_model.revision}, ${TRANSFORMERS_PKG}@${settings.transformersVersion}, ${ORT_PKG}@${ort || "unknown"}`,
    );
  })();
  if (settings.rank) void _ready.then(_warm);
};

export const rankingConfig = async () => {
  await _ready;
  const {
    device,
    gpuDtype,
    wasmDtype,
    weakMatches,
    matchThreshold,
    sameThreshold,
    textWeight,
    batchSize,
    fetchConcurrency,
    rank,
  } = _settings;
  return Response.json(
    {
      model: _model.repo,
      revision: _model.revision,
      device,
      gpuDtype,
      wasmDtype,
      weakMatches,
      matchThreshold: matchThreshold / 100,
      sameThreshold: sameThreshold / 100,
      textWeight,
      batchSize,
      fetchConcurrency,
      rank,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
};
