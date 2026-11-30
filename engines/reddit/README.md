# Reddit

Searches Reddit posts. `!r fedora vs arch` searches only Reddit.

Reddit shut down its public RSS feeds on November 13, 2026, and it blocks logged-out `.json` and HTML search requests. Searches from a signed-in account still work, so the engine sends the session cookie of an account you give it.

## Getting the cookie

Use a spare account, not your main one.

1. Open a private window (incognito in Chrome) and log in to the spare account on reddit.com.
2. Press F12 to open the developer tools.
3. Open **Storage** in Firefox, or **Application** in Chrome, then **Cookies** > `https://www.reddit.com`.
4. Copy the value of `reddit_session`. It starts with `eyJ`.
5. Paste it into **Session cookie** in the engine settings.
6. Close the private window. Don't log out: logging out ends the session and the cookie stops working.

The cookie lasts about six months. The settings show how many days it has left, and the engine reports an error once it has expired or Reddit stops accepting it. To renew it, repeat the steps above.

## Settings

| Setting        | What it does                                                                               |
| -------------- | ------------------------------------------------------------------------------------------ |
| Session cookie | The `reddit_session` value from above. degoog stores it as a secret and never sends it to the browser. |
| Cookie expiry  | Shows when the cookie runs out. Appears once a cookie is saved.                            |
| Include NSFW   | Show NSFW posts. The account's own Reddit settings still apply.                            |
| Sort By        | Hot, relevance, new, top or most comments.                                                 |

Each page of degoog results is three pages of Reddit results, about 21 posts. Later pages take a little longer, because Reddit only hands out the link to the next page on the one before it.

The engine needs degoog 1.1.0 or later.

## Translations

The engine ships English and Italian in `locales/`. To add a language, copy `locales/en.json` to `locales/<code>.json` and translate the values. Keep the keys as they are.
