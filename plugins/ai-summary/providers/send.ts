let _fetch;

export const connect = ({ fetch }) => {
  _fetch = fetch;
};

export const send = (url, init) => _fetch(url, { ...init, proxy: false });

export const reason = (err) => err?.code ?? err?.name ?? "Error";

export const tellFailure = (logNs, err, signal) => {
  if (!signal?.aborted) console.warn(logNs, "request failed", reason(err));
};

const CODE = /^[\w.-]{1,60}$/;
const NOT_FOUND = 404;

export const troubleIn = async (res, model) => {
  const body = await res.json().catch(() => null);
  const { code, status, type, param } = [body].flat()[0]?.error ?? {};
  const facts = [res.status, code, status, type, param].map((fact) =>
    String(fact ?? ""),
  );
  const trouble = [...new Set(facts)]
    .filter((fact) => CODE.test(fact))
    .join(" ");
  return model && res.status === NOT_FOUND
    ? `${trouble}, is the model ${JSON.stringify(model)} installed?`
    : trouble;
};
