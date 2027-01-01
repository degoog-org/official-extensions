const PLACEHOLDER = /\{\{\{s\}\}\}|%s/g;
const WITH_SCHEME = /^https?:\/\//i;

const _encoded = (query, { encodeQuery, spaceToPlus }) => {
  if (!encodeQuery) return query;
  const encoded = encodeURIComponent(query);
  return spaceToPlus ? encoded.replaceAll("%20", "+") : encoded;
};

const _filled = (bang, query) =>
  bang.url.replace(PLACEHOLDER, () => _encoded(query, bang));

const _siteOf = ({ url }) => {
  const address = url.replace(PLACEHOLDER, "");
  return URL.canParse(address) ? new URL(address) : null;
};

const _baseOf = (bang) => {
  const site = _siteOf(bang);
  return site && site.origin + site.pathname;
};

const _snapOf = (bang) => {
  const host = bang.snapDomain || _siteOf(bang)?.hostname;
  if (!host) return "";
  return WITH_SCHEME.test(host) ? host : `https://${host.replace(/^\/+/, "")}`;
};

const _pickedFrom = (query, regex) => {
  try {
    const match = new RegExp(regex).exec(query);
    return match ? (match[1] ?? match[0]) : query;
  } catch {
    return query;
  }
};

export const addressOf = (bang, typed) => {
  const query = typed.trim();
  if (query)
    return _filled(bang, bang.regex ? _pickedFrom(query, bang.regex) : query);
  return (
    (bang.openBase && _baseOf(bang)) ||
    (bang.openSnap && _snapOf(bang)) ||
    _filled(bang, "")
  );
};
