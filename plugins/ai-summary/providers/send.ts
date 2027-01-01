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

export const troubleIn = async (res) => {
  const body = await res.json().catch(() => null);
  const { code, status, type, param } = [body].flat()[0]?.error ?? {};
  const facts = [res.status, code, status, type, param].map((fact) => String(fact ?? ""));
  return [...new Set(facts)].filter((fact) => CODE.test(fact)).join(" ");
};
