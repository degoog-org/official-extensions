const HF_RE =
  /^https:\/\/huggingface\.co\/([^/]+\/[^/]+)\/resolve\/([^/]+)\/(.+)$/;
const MB = 1024 * 1024;
const MAX_THREADS = 4;
const CLIP_TOKENS = 77;

const Device = Object.freeze({
  WebGpu: "webgpu",
  Wasm: "wasm",
});

const DEVICE_LABELS = Object.freeze({
  [Device.WebGpu]: "WebGPU",
  [Device.Wasm]: "WebAssembly",
});

export const Stage = Object.freeze({
  Runtime: "runtime",
  Model: "model",
  Download: "download",
  Device: "device",
  Source: "source",
  Ready: "ready",
});

const PCT_STAGES = new Set([Stage.Model, Stage.Download]);
const F16_DTYPES = new Set(["fp16", "q4f16"]);
const GPU_F16 = "shader-f16";
const FP32 = "fp32";
const HASH_SIDE = 32;
const HASH_LOW = 8;
const HASH_BITS = HASH_LOW * HASH_LOW;

const _fetched = new Set();
const _watchers = new Set();
let _runtimePromise = null;
let _clipPromise = null;
let _primed = null;
let _device = Device.Wasm;
let _stage = { key: Stage.Runtime, pct: null, vars: {} };

export const deviceName = (device) =>
  DEVICE_LABELS[device] ?? DEVICE_LABELS[Device.Wasm];

const _mb = (bytes) => Math.max(1, Math.round((bytes ?? 0) / MB));

const _setStage = (key, pct = null, vars = {}) => {
  _stage = { key, pct, vars };
  _watchers.forEach((fn) => fn(_stage));
};

export const watchStage = (fn) => {
  _watchers.add(fn);
  fn(_stage);
  return () => _watchers.delete(fn);
};

let _routes;
let _configPromise = null;

export const connect = (ctx) => {
  _routes = ctx;
};

export const loadConfig = () => {
  _configPromise ??= _routes.api("config");
  _configPromise.catch(() => {
    _configPromise = null;
  });
  return _configPromise;
};

const _onProgress = (p) => {
  if (!p?.file?.endsWith(".onnx")) return;
  if (p.status === "progress") {
    const key = _fetched.has(p.file) ? Stage.Download : Stage.Model;
    _setStage(key, Math.round(p.progress ?? 0), {
      loaded: _mb(p.loaded),
      total: _mb(p.total),
    });
  }
  if (p.status === "done")
    _setStage(Stage.Device, null, { device: deviceName(_device) });
};

const _modelFetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const match = HF_RE.exec(url);
  if (match) {
    const [, repo, revision, file] = match;
    if (!new Headers(init?.headers).has("range")) _fetched.add(file);
    const cfg = revision === "main" ? await loadConfig() : null;
    const params = new URLSearchParams({
      f: file,
      m: repo,
      r: cfg?.model === repo ? cfg.revision : decodeURIComponent(revision),
    });
    return fetch(_routes.routeUrl(`model?${params}`), init);
  }
  const resolved = new URL(url, window.location.href);
  if (
    resolved.origin === window.location.origin ||
    resolved.protocol === "blob:" ||
    resolved.protocol === "data:"
  ) {
    return fetch(input, init);
  }
  return Promise.reject(
    new Error(`image-search blocked an external request to ${url}`),
  );
};

export const loadRuntime = () => {
  _runtimePromise ??= (async () => {
    const T = await import(_routes.routeUrl("runtime?f=transformers.min.js"));
    T.env.allowLocalModels = false;
    T.env.useBrowserCache = typeof caches !== "undefined";
    T.env.backends.onnx.wasm.wasmPaths = `${window.location.origin}${_routes.routeUrl("ort/")}`;
    T.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated
      ? Math.min(MAX_THREADS, navigator.hardwareConcurrency || 1)
      : 1;
    T.env.fetch = _modelFetch;
    return T;
  })();
  _runtimePromise.catch(() => {
    _runtimePromise = null;
  });
  return _runtimePromise;
};

const _loadVision = async (T, cfg, device, dtype) => {
  _device = device;
  _setStage(Stage.Model);
  const vision = await T.CLIPVisionModelWithProjection.from_pretrained(
    cfg.model,
    { revision: cfg.revision, progress_callback: _onProgress, device, dtype },
  );
  return { device, dtype, vision };
};

const _gpuAdapter = (cfg) =>
  cfg.device !== Device.Wasm && navigator.gpu
    ? navigator.gpu.requestAdapter().catch(() => null)
    : null;

const _gpuDtype = (gpu, dtype) =>
  F16_DTYPES.has(dtype) && !gpu.features?.has(GPU_F16) ? FP32 : dtype;

const _pickEngine = async (T, cfg) => {
  const gpu = await _gpuAdapter(cfg);
  if (!gpu && cfg.device === Device.WebGpu)
    throw new Error("WebGPU is not available in this browser");
  if (gpu) {
    try {
      return await _loadVision(
        T,
        cfg,
        Device.WebGpu,
        _gpuDtype(gpu, cfg.gpuDtype),
      );
    } catch (err) {
      if (cfg.device === Device.WebGpu) throw err;
      console.warn("[image-search] WebGPU unavailable, using WebAssembly", err);
    }
  }
  return _loadVision(T, cfg, Device.Wasm, cfg.wasmDtype);
};

const _textLoader = (T, cfg, engine) => {
  let textModel = null;
  return () => {
    textModel ??= (async () => {
      const loaded = {
        tokenizer: await T.AutoTokenizer.from_pretrained(cfg.model, {
          revision: cfg.revision,
        }),
        model: await T.CLIPTextModelWithProjection.from_pretrained(cfg.model, {
          revision: cfg.revision,
          progress_callback: _onProgress,
          device: engine.device,
          dtype: engine.dtype,
        }),
      };
      _setStage(Stage.Ready);
      return loaded;
    })();
    textModel.catch(() => {
      textModel = null;
    });
    return textModel;
  };
};

const _loadClip = (cfg) => {
  _clipPromise ??= (async () => {
    _setStage(Stage.Runtime);
    const T = await loadRuntime();
    _setStage(Stage.Model);
    const processor = await T.AutoProcessor.from_pretrained(cfg.model, {
      revision: cfg.revision,
    });
    const engine = await _pickEngine(T, cfg);
    return { T, processor, ...engine, text: _textLoader(T, cfg, engine) };
  })();
  _clipPromise.catch(() => {
    _clipPromise = null;
  });
  return _clipPromise;
};

const _unit = (data, dim, index) => {
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += data[index * dim + i] ** 2;
  norm = Math.sqrt(norm) || 1;
  const out = new Float32Array(dim);
  for (let i = 0; i < dim; i++) out[i] = data[index * dim + i] / norm;
  return out;
};

export const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

export const embedImages = async (clip, images) => {
  const { image_embeds } = await clip.vision(await clip.processor(images));
  return images.map((_, i) =>
    _unit(image_embeds.data, image_embeds.dims[1], i),
  );
};

const _cosTable = (() => {
  const table = new Float64Array(HASH_LOW * HASH_SIDE);
  for (let u = 0; u < HASH_LOW; u++)
    for (let x = 0; x < HASH_SIDE; x++)
      table[u * HASH_SIDE + x] = Math.cos(
        ((2 * x + 1) * u * Math.PI) / (2 * HASH_SIDE),
      );
  return table;
})();

const _luma = (raw) => {
  const { data, width, height, channels } = raw;
  const out = new Float64Array(HASH_SIDE * HASH_SIDE);
  const count = new Float64Array(HASH_SIDE * HASH_SIDE);
  for (let y = 0; y < height; y++) {
    const row = Math.min(HASH_SIDE - 1, Math.floor((y * HASH_SIDE) / height));
    for (let x = 0; x < width; x++) {
      const col = Math.min(HASH_SIDE - 1, Math.floor((x * HASH_SIDE) / width));
      const i = (y * width + x) * channels;
      const v =
        channels >= 3
          ? 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
          : data[i];
      out[row * HASH_SIDE + col] += v;
      count[row * HASH_SIDE + col]++;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= count[i] || 1;
  return out;
};

export const phash = (raw) => {
  const px = _luma(raw);
  const rows = new Float64Array(HASH_SIDE * HASH_LOW);
  for (let y = 0; y < HASH_SIDE; y++)
    for (let v = 0; v < HASH_LOW; v++) {
      let s = 0;
      for (let x = 0; x < HASH_SIDE; x++)
        s += px[y * HASH_SIDE + x] * _cosTable[v * HASH_SIDE + x];
      rows[y * HASH_LOW + v] = s;
    }
  const dct = new Float64Array(HASH_BITS);
  for (let u = 0; u < HASH_LOW; u++)
    for (let v = 0; v < HASH_LOW; v++) {
      let s = 0;
      for (let y = 0; y < HASH_SIDE; y++)
        s += rows[y * HASH_LOW + v] * _cosTable[u * HASH_SIDE + y];
      dct[u * HASH_LOW + v] = s;
    }
  const median = [...dct.slice(1)].sort((a, b) => a - b)[(HASH_BITS - 1) >> 1];
  return Uint8Array.from(dct, (c) => (c > median ? 1 : 0));
};

export const hashSimilarity = (a, b) => {
  let same = 0;
  for (let i = 0; i < HASH_BITS; i++) if (a[i] === b[i]) same++;
  return same / HASH_BITS;
};

const _embedText = async (clip, text) => {
  const { tokenizer, model } = await clip.text();
  const inputs = tokenizer([text], {
    padding: "max_length",
    max_length: CLIP_TOKENS,
    truncation: true,
  });
  const eos = tokenizer.eos_token_id;
  if (eos != null) {
    const ids = inputs.input_ids.data;
    const end = ids.indexOf(BigInt(eos));
    if (end >= 0) ids.fill(0n, end + 1);
  }
  const { text_embeds } = await model(inputs);
  return _unit(text_embeds.data, text_embeds.dims[1], 0);
};

export const prime = (image) => {
  if (_primed?.image === image) return _primed.promise;
  const promise = (async () => {
    const cfg = await loadConfig();
    const clip = await _loadClip(cfg);
    _setStage(Stage.Source, null, { device: deviceName(clip.device) });
    const raw = await clip.T.RawImage.fromURL(image);
    const [source] = await embedImages(clip, [raw]);
    _setStage(Stage.Ready);
    return { cfg, clip, source, hash: phash(raw) };
  })();
  _primed = { image, promise };
  promise.catch((err) => {
    console.warn("[image-search] could not prepare the ranking model", err);
    if (_primed?.promise === promise) _primed = null;
  });
  return promise;
};

export const warmUp = (active) =>
  prime(active.image)
    .then(({ cfg, clip }) =>
      active.text && cfg.textWeight > 0 ? clip.text() : null,
    )
    .catch((err) => console.warn("[image-search] warm up failed", err));

export const textVector = async ({ cfg, clip }, active) => {
  if (!active.text || cfg.textWeight <= 0) return null;
  try {
    return await _embedText(clip, active.text);
  } catch (err) {
    console.warn("[image-search] could not embed the typed words", err);
    return null;
  }
};
