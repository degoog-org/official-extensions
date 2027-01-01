export interface App {
  label: string;
  url: string;
  picture: string;
}

const DASHBOARD_ICONS =
  "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png";
const SELFHST_ICONS = "https://cdn.jsdelivr.net/gh/selfhst/icons/png";
const ADDRESS = /^(https?:\/\/|\/|data:image\/)/i;
const SELFHST = /^sh-/i;

const _text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const _picture = (icon: string): string => {
  if (icon.startsWith("//")) return `https:${icon}`;
  if (!icon || ADDRESS.test(icon)) return icon;
  const isSelfhst = SELFHST.test(icon);
  const name = encodeURIComponent(icon.replace(SELFHST, ""));
  return `${isSelfhst ? SELFHST_ICONS : DASHBOARD_ICONS}/${name}.png`;
};

const _saved = (list: string): unknown[] => {
  try {
    const apps: unknown = JSON.parse(list);
    return Array.isArray(apps) ? apps : [];
  } catch {
    return [];
  }
};

export const appsIn = (list: string): App[] =>
  _saved(list)
    .map((saved) => (saved ?? {}) as Record<string, unknown>)
    .map(({ label, url, icon }) => ({
      label: _text(label),
      url: _text(url),
      picture: _picture(_text(icon)),
    }))
    .filter(({ label, url }) => label && url);
