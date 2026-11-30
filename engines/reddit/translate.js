import { ID } from "./const/feed.js";

export const translate = (t, key, fallback, vars) => {
  const value = t?.(`${ID}.${key}`, vars);
  if (typeof value === "string" && value !== `${ID}.${key}`) return value;
  if (!vars) return fallback;
  return fallback.replace(/\{([^}]+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
};
