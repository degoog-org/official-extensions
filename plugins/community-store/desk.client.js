const SIGNED_OUT = 401;
const LONGEST_REASON = 200;

const _withGit = (url) => (url.endsWith(".git") ? url : `${url}.git`);

const _sameStore = (a, b) => _withGit(a) === _withGit(b);

const _isNewer = (offered, have) => {
  const parts = (version) =>
    version.split(/[^\d]+/).map((part) => Number(part) || 0);
  const [a, b] = [parts(offered), parts(have)];
  const place = Array.from({ length: Math.max(a.length, b.length) }).findIndex(
    (_each, at) => (a[at] ?? 0) !== (b[at] ?? 0),
  );
  return place >= 0 && (a[place] ?? 0) > (b[place] ?? 0);
};

class Refused extends Error {
  constructor(status, reason) {
    super(`the store answered ${status}`);
    this.status = status;
    this.reason = String(reason ?? "").slice(0, LONGEST_REASON);
  }
}

const _call = async (path, body) => {
  const response = await fetch(
    `${window.__DEGOOG_BASE_URL__ ?? ""}/api/store/${path}`,
    body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new Refused(response.status, answer.error);
  return answer;
};

export const readDesk = async () => {
  const [{ repos }, { installed }] = await Promise.all([
    _call("repos"),
    _call("installed"),
  ]);
  return { repos, installed };
};

export const newStores = (item, { repos }) =>
  [{ name: item.storeName, git: item.git }, ...item.brings].filter(
    ({ git }) => !repos.some(({ url }) => _sameStore(url, git)),
  );

const _foundIn = (item, { installed }) =>
  installed.find(
    ({ repoUrl, itemPath, type }) =>
      type === item.kind &&
      itemPath.replace(/\/$/, "") === item.path &&
      _sameStore(repoUrl, item.git),
  );

export const statusOf = (item, state) => {
  if (!item.git || !state.desk) return null;
  const have = _foundIn(item, state.desk);
  return {
    ...state.jobs?.[item.id],
    installed: Boolean(have),
    newer: Boolean(have && _isNewer(item.version, have.version ?? "")),
  };
};

const _storeFor = async (item, { repos }) => {
  const store = repos.find(({ url }) => _sameStore(url, item.git));
  if (!store) return _call("repos", { url: item.git });
  await _call("repos/refresh", { url: store.url });
  return store;
};

const JOBS = {
  install: async (item, desk) => {
    const store = await _storeFor(item, desk);
    const { items } = await _call(
      `items/${encodeURIComponent(store.localPath)}`,
    );
    const offered = items.find(
      ({ path, type }) =>
        path.replace(/\/$/, "") === item.path && type === item.kind,
    );
    if (!offered) return "notThere";
    await _call("install", {
      repoUrl: store.url,
      itemPath: offered.path,
      type: offered.type,
    });
  },
  update: async (item, desk) => {
    const { repoUrl, itemPath, type } = _foundIn(item, desk);
    await _call("repos/refresh", { url: repoUrl });
    await _call("update", { repoUrl, itemPath, type });
  },
  remove: async (item, desk) => {
    const { repoUrl, itemPath, type } = _foundIn(item, desk);
    await _call("uninstall", { repoUrl, itemPath, type });
  },
};

export const doJob = async (job, item, state, t) => {
  const note = (value) => {
    state.jobs = { ...state.jobs, [item.id]: value };
  };
  note({ busy: job });
  let failed;
  let reason = "";
  try {
    failed = await JOBS[job](item, state.desk);
  } catch (err) {
    console.warn(`[community-store] ${job} failed: ${err.message}`);
    failed = err.status === SIGNED_OUT ? "signedOut" : job;
    reason = err.reason ?? "";
  }
  const desk = await readDesk().catch(() => state.desk);
  state.desk = desk;
  note(
    failed && {
      failed: t(`failed.${failed}`, { name: item.name, reason }).trim(),
    },
  );
};
