const _tell = (reason) => console.error("[voice-search]", reason);

const _merged = (chunks) => {
  const sound = new Float32Array(
    chunks.reduce((total, { length }) => total + length, 0),
  );
  let at = 0;
  for (const chunk of chunks) {
    sound.set(chunk, at);
    at += chunk.length;
  }
  return sound;
};

export const openRecognizer = ({ file, routeUrl }) => {
  const jobs = new Map();
  const model = { isReady: false, percent: null };
  let worker = null;
  let listener = null;
  let count = 0;

  const fail = (reason) => {
    _tell(reason);
    worker?.terminate();
    worker = null;
    jobs.clear();
    Object.assign(model, { isReady: false, percent: null });
    listener?.onFailure();
  };

  const answer = ({ id, text, error }) => {
    if (error) _tell(error);
    jobs.get(id)?.(text ?? "");
    jobs.delete(id);
  };

  const receive = ({ data }) => {
    if (data.type === "failed") fail(data.error);
    else if (data.type === "answer") answer(data);
    else {
      Object.assign(model, data.model);
      listener?.onProgress();
    }
  };

  return {
    model,
    listen: (to) => {
      listener = to;
    },
    start: (config) => {
      if (worker) return;
      worker = new Worker(file("worker.client.js"), { type: "module" });
      worker.onmessage = receive;
      worker.onerror = ({ message }) => fail(message);
      worker.postMessage({
        type: "load",
        route: new URL(routeUrl(), location.href).href,
        config,
      });
    },
    transcribe: (chunks, { isPreview, language }) =>
      new Promise((resolve) => {
        const sound = _merged(chunks);
        const id = ++count;
        jobs.set(id, resolve);
        worker?.postMessage(
          { type: "transcribe", id, sound, isPreview, language },
          [sound.buffer],
        );
      }),
  };
};
