import { COOKIE_NAME, DAY_MS } from "./const/feed.js";

export const cleanCookie = (raw) =>
  String(raw ?? "")
    .trim()
    .replace(new RegExp(`^${COOKIE_NAME}=`), "")
    .replace(/;.*$/, "")
    .trim();

export const cookieExpiry = (cookie) => {
  const payload = cookie.split(".")[1];
  if (!payload) return null;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
};

export const daysLeft = (expiry, now = Date.now()) => Math.ceil((expiry - now) / DAY_MS);
