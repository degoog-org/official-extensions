export const DTYPES = [
  "fp32",
  "fp16",
  "q8",
  "int8",
  "uint8",
  "q4",
  "q4f16",
  "bnb4",
];
export const DEVICES = ["auto", "webgpu", "wasm"];
export const BRAND_COLORS = [
  "var(--brand-blue)",
  "var(--danger)",
  "var(--brand-yellow)",
  "var(--success)",
];
export const MODEL = "onnx-community/whisper-base";
export const REVISION = "1846881b6b3a3024392c1eea3ad983695bc23925";

const LISTENING = "Listening";
const SPEECH_MODEL = "Speech model, runs in the browser";
const RUNTIME = "Speech runtime";
const LOOK = "Appearance";

const DEVICE_LABELS = [
  "WebGPU if available, otherwise WebAssembly",
  "WebGPU only",
  "WebAssembly only",
];
const DTYPE_LABELS = [
  "fp32, largest and exact",
  "fp16, half the size",
  "q8, a quarter of the size",
  ...DTYPES.slice(3),
];
const ON_GPU = { key: "device", equals: ["auto", "webgpu"] };
const ON_WASM = { key: "device", equals: ["auto", "wasm"] };

const CHECKSUMS = [
  "transformers.min.js 1475fd440e9932ab206682ee42cb18f6097403e9ee77ea62084c592d0f83597d",
  "ort-wasm-simd-threaded.mjs c57ca56328877353a575e51bbca6f18450027d6c9bf2307a2cb2c41363b4de9f",
  "ort-wasm-simd-threaded.wasm 06ba057753da3847e4c24f02d91ab133455b0817c69a44993a9a53a2146df9e3",
  "ort-wasm-simd-threaded.jsep.mjs c2f80e915e9df63289788a99d434d8c4e00e64e9c1f030f4b80b022458dd2c99",
  "ort-wasm-simd-threaded.jsep.wasm 62ff86b2f2fa3a79eb87a7e4720e8ea9051942bf975f314181bf7dcef2feac06",
  "ort-wasm-simd-threaded.jspi.mjs 6b37a3974dbd96a752fdc1805e1bdc2dca3ead7e380703c092240c2352c71dbf",
  "ort-wasm-simd-threaded.jspi.wasm 173146c55eb8c7e01f8be3f7b7376fbde14118d91607583ab7caf4feac98e59c",
  "ort-wasm-simd-threaded.asyncify.mjs 0966b6105cd936744498aa60df7a22cbd47af3374dbc64a9ab561c08a71e3611",
  "ort-wasm-simd-threaded.asyncify.wasm 49871f5a4409519797e127440868a6d1923339d9185907f301a5b2a1d90af082",
].join("\n");

export const FIELDS = [
  {
    key: "transparency",
    label: "Where your voice goes",
    type: "info",
    description:
      "The browser records the microphone and Whisper turns the audio into text on the visitor's device. This server never receives audio, only the finished search. It downloads the model and runtime once from the hosts below, and browsers load them from this instance.",
  },
  {
    key: "triggerWord",
    label: "Trigger word",
    type: "text",
    default: "search",
    placeholder: "search",
    fieldset: LISTENING,
    description:
      'Say it last to run the search, as in "adam sandler search". Voice search drops it from the query. It can be more than one word.',
  },
  {
    key: "language",
    label: "Language",
    type: "text",
    placeholder: "en",
    fieldset: LISTENING,
    description:
      "Two-letter code such as en, it or de. Leave blank to use the page language. English-only models such as whisper-base.en ignore it.",
  },
  {
    key: "silenceSeconds",
    label: "Seconds of silence before it stops",
    type: "number",
    default: 8,
    min: 0,
    max: 120,
    fieldset: LISTENING,
    description:
      "With 0 it keeps listening until someone presses the microphone again.",
  },
  {
    key: "searchOnSilence",
    label: "Search when listening stops",
    type: "toggle",
    fieldset: LISTENING,
    description:
      "When listening stops after silence, search what it heard, even without the trigger word.",
  },
  {
    key: "livePreview",
    label: "Show words while speaking",
    type: "toggle",
    default: true,
    fieldset: LISTENING,
    description:
      "Transcribes the phrase while the visitor is still talking. Slow devices feel the extra work.",
  },
  {
    key: "previewMs",
    label: "Milliseconds between live word updates",
    type: "number",
    default: 1200,
    min: 300,
    max: 5000,
    advanced: true,
    fieldset: LISTENING,
    visibleWhen: { key: "livePreview", equals: "true" },
  },
  {
    key: "pauseMs",
    label: "Milliseconds of quiet that end a phrase",
    type: "number",
    default: 700,
    min: 200,
    max: 3000,
    advanced: true,
    fieldset: LISTENING,
    description:
      "After this pause Whisper transcribes the phrase and voice search checks it for the trigger word.",
  },
  {
    key: "maxPhraseSeconds",
    label: "Longest phrase in seconds",
    type: "number",
    default: 15,
    min: 3,
    max: 30,
    advanced: true,
    fieldset: LISTENING,
    description:
      "Voice search cuts longer speech here. Whisper takes at most 30 seconds at a time.",
  },
  {
    key: "vadThreshold",
    label: "Speech threshold",
    type: "number",
    default: 3,
    min: 1.2,
    max: 20,
    step: 0.1,
    advanced: true,
    fieldset: LISTENING,
    description:
      "How many times louder than the background noise counts as speech. Raise it in noisy rooms.",
  },
  {
    key: "model",
    label: "Speech model",
    type: "text",
    default: MODEL,
    placeholder: "owner/repo",
    fieldset: SPEECH_MODEL,
    description:
      "A Whisper model in transformers.js ONNX format. whisper-tiny is the fastest, whisper-base is the default, whisper-small is the most accurate and the largest. Models ending in .en only understand English. Find models lists them.",
    optionsFrom: { dependsOn: ["modelHost"], refreshLabel: "Find models" },
  },
  {
    key: "revision",
    label: "Model revision",
    type: "text",
    default: REVISION,
    placeholder: "main",
    fieldset: SPEECH_MODEL,
    description:
      "Branch, tag or commit. The default is a pinned commit of the default model. Leave it blank or pick another model to use the latest commit on main.",
  },
  {
    key: "device",
    label: "Run on",
    type: "select",
    default: "auto",
    options: DEVICES,
    optionLabels: DEVICE_LABELS,
    advanced: true,
    fieldset: SPEECH_MODEL,
  },
  {
    key: "gpuEncoderDtype",
    label: "WebGPU encoder precision",
    type: "select",
    default: "fp32",
    options: DTYPES,
    optionLabels: DTYPE_LABELS,
    advanced: true,
    fieldset: SPEECH_MODEL,
    description:
      "The model needs this file, for example onnx/encoder_model.onnx for fp32. On WebGPU, Whisper's encoder loses accuracy below fp32.",
    visibleWhen: ON_GPU,
  },
  {
    key: "gpuDecoderDtype",
    label: "WebGPU decoder precision",
    type: "select",
    default: "q4",
    options: DTYPES,
    optionLabels: DTYPE_LABELS,
    advanced: true,
    fieldset: SPEECH_MODEL,
    description: "For example onnx/decoder_model_merged_q4.onnx for q4.",
    visibleWhen: ON_GPU,
  },
  {
    key: "wasmEncoderDtype",
    label: "WebAssembly encoder precision",
    type: "select",
    default: "q8",
    options: DTYPES,
    optionLabels: DTYPE_LABELS,
    advanced: true,
    fieldset: SPEECH_MODEL,
    description: "For example onnx/encoder_model_quantized.onnx for q8.",
    visibleWhen: ON_WASM,
  },
  {
    key: "wasmDecoderDtype",
    label: "WebAssembly decoder precision",
    type: "select",
    default: "q8",
    options: DTYPES,
    optionLabels: DTYPE_LABELS,
    advanced: true,
    fieldset: SPEECH_MODEL,
    description: "For example onnx/decoder_model_merged_quantized.onnx for q8.",
    visibleWhen: ON_WASM,
  },
  {
    key: "modelHost",
    label: "Model download host",
    type: "url",
    default: "https://huggingface.co",
    advanced: true,
    fieldset: SPEECH_MODEL,
    description:
      "This server downloads the model from here once. Any host with the Hugging Face layout works, a mirror too.",
  },
  {
    key: "runtimeHost",
    label: "Runtime download host",
    type: "url",
    default: "https://cdn.jsdelivr.net/npm",
    advanced: true,
    fieldset: RUNTIME,
    description:
      "An npm CDN that serves package@version/path, such as cdn.jsdelivr.net/npm or unpkg.com.",
  },
  {
    key: "transformersVersion",
    label: "transformers.js version",
    type: "text",
    default: "4.3.0",
    advanced: true,
    fieldset: RUNTIME,
  },
  {
    key: "ortVersion",
    label: "onnxruntime-web version",
    type: "text",
    placeholder: "Same as transformers.js",
    advanced: true,
    fieldset: RUNTIME,
    description: "Leave blank to use the version transformers.js depends on.",
  },
  {
    key: "checksums",
    label: "Runtime checksums",
    type: "textarea",
    default: CHECKSUMS,
    advanced: true,
    fieldset: RUNTIME,
    description:
      "One file name and SHA-256 per line. The server refuses a download that doesn't match. The defaults match the default versions, so update or clear them when you change a version. The server doesn't check files missing from the list.",
  },
  {
    key: "waveColors",
    label: "Wave colours",
    type: "text",
    placeholder: BRAND_COLORS.join(", "),
    fieldset: LOOK,
    description:
      "Up to 6 CSS colours or variables, separated by commas. Leave blank to use the theme's brand colours.",
  },
];
