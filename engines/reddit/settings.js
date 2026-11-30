import { EXPIRY_WARN_DAYS, SORTS, SORT_LABELS } from "./const/feed.js";
import { cookieExpiry, daysLeft } from "./cookie.js";
import { translate } from "./translate.js";

const _expiryStatus = (t, cookie) => {
  const expiry = cookieExpiry(cookie);
  if (!expiry) {
    return translate(
      t,
      "status.unknown",
      "Can't read an expiry date from this cookie. Check you copied the whole reddit_session value.",
    );
  }
  const date = new Date(expiry).toISOString().slice(0, 10);
  const days = daysLeft(expiry);
  if (days <= 0) {
    return translate(t, "status.expired", "This cookie expired on {date}. Copy a fresh one to get Reddit results again.", { date });
  }
  if (days === 1) {
    return translate(t, "status.lastDay", "This cookie expires within a day, on {date}. Copy a fresh one now.", { date });
  }
  if (days <= EXPIRY_WARN_DAYS) {
    return translate(t, "status.soon", "This cookie expires in {days} days, on {date}. Copy a fresh one soon.", { days, date });
  }
  return translate(t, "status.valid", "This cookie expires in {days} days, on {date}.", { days, date });
};

export const buildSettingsSchema = (t, cookie) => [
  {
    key: "sessionCookie",
    label: "Session cookie",
    type: "password",
    secret: true,
    required: true,
    placeholder: "eyJhbGciOiJSUzI1NiIs...",
    description:
      "Reddit only answers searches from signed-in accounts. Open a private window and log in to a spare Reddit account. Press F12, open Storage (Firefox) or Application (Chrome), then Cookies > https://www.reddit.com, and copy the value of reddit_session. Paste it here, then close the private window without logging out. Logging out ends the session and the cookie stops working.",
  },
  ...(cookie
    ? [
        {
          key: "cookieStatus",
          label: "Cookie expiry",
          type: "info",
          description: _expiryStatus(t, cookie),
        },
      ]
    : []),
  {
    key: "includeNsfw",
    label: "Include NSFW",
    type: "toggle",
    description: "Show NSFW posts in search results.",
  },
  {
    key: "sortBy",
    label: "Sort By",
    type: "select",
    options: SORTS,
    optionLabels: SORTS.map((s) => translate(t, `options.sortBy.${s}`, SORT_LABELS[s])),
    description: "How to sort Reddit search results.",
    default: "hot",
  },
];
