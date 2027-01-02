const MODEL_ADDRESS =
  /^https:\/\/huggingface\.co\/[^/]+\/[^/]+\/resolve\/[^/]+\/(.+)$/;
const NOISES = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪+/g;
const ENGLISH_ONLY = /\.en$/i;
const IN_PAGE = ["blob:", "data:"];

const _waiting = [];
let _listening;
let _isBusy = false;

const _reason = (err) => err?.message ?? String(err);

const _ownFetch = (route) => (input, init) => {
  const address = typeof input === "string" ? input : input.url;
  const [, name] = MODEL_ADDRESS.exec(address) ?? [];
  if (name) return fetch(`${route}model?f=${encodeURIComponent(name)}`, init);
  const { origin, protocol } = new URL(address, self.location.href);
  if (origin === self.location.origin || IN_PAGE.includes(protocol))
    return fetch(input, init);
  return Promise.reject(
    new Error(`${origin} is another site, nothing is loaded from there`),
  );
};

const _progress = () => {
  const files = new Map();
  return ({ status, file, loaded = 0, total = 0 }) => {
    if (status !== "progress" || !file?.endsWith(".onnx")) return;
    files.set(file, { loaded, total });
    const sum = (key) =>
      [...files.values()].reduce((all, each) => all + each[key], 0);
    if (sum("total")) {
      self.postMessage({
        type: "model",
        model: { percent: Math.round((sum("loaded") / sum("total")) * 100) },
      });
    }
  };
};

const _hasGpu = async () =>
  Boolean(await self.navigator.gpu?.requestAdapter().catch(() => null));

const _load = async (
  route,
  { model, revision, device, gpuDtype, wasmDtype },
) => {
  const { env, pipeline } = await import(
    `${route}runtime?f=transformers.min.js`
  );
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  env.fetch = _ownFetch(route);
  Object.assign(env.backends.onnx.wasm, {
    wasmPaths: `${route}ort/`,
    numThreads: 1,
  });
  const open = (on, dtype) =>
    pipeline("automatic-speech-recognition", model, {
      revision,
      device: on,
      dtype,
      progress_callback: _progress(),
    });
  if (device === "wasm") return open("wasm", wasmDtype);
  if (await _hasGpu()) {
    try {
      return await open("webgpu", gpuDtype);
    } catch (err) {
      if (device === "webgpu") throw err;
      console.warn(
        "[voice-search] WebGPU doesn't work here, using WebAssembly",
        err,
      );
    }
  } else if (device === "webgpu") {
    throw new Error("this browser has no WebGPU");
  }
  return open("wasm", wasmDtype);
};

const _start = async ({ route, config }) => {
  const recognize = await _load(route, config);
  const isEnglishOnly = ENGLISH_ONLY.test(config.model);
  return async ({ sound, language }) => {
    const { text } = await recognize(
      sound,
      isEnglishOnly ? {} : { language: language || null, task: "transcribe" },
    );
    return text.replace(NOISES, " ").replace(/\s+/g, " ").trim();
  };
};

const _answer = async (job) => {
  const isOutdated = job.isPreview && _waiting.length > 0;
  if (isOutdated) return {};
  try {
    return { text: await (await _listening)(job) };
  } catch (err) {
    return { error: _reason(err) };
  }
};

async function _work() {
  if (_isBusy) return;
  _isBusy = true;
  while (_waiting.length) {
    const job = _waiting.shift();
    self.postMessage({ type: "answer", id: job.id, ...(await _answer(job)) });
  }
  _isBusy = false;
}

self.onmessage = ({ data }) => {
  if (data.type === "load") {
    _listening = _start(data);
    _listening.then(
      () => self.postMessage({ type: "model", model: { isReady: true } }),
      (err) => self.postMessage({ type: "failed", error: _reason(err) }),
    );
    return;
  }
  _waiting.push(data);
  void _work();
};
