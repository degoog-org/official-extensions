import { Badge, Card, Grid, Icon, Image, extension } from "degoog";

const GITHUB_HOST = "github.com";
const GITHUB_API = "https://api.github.com";
const CACHE_TTL_MS = 60 * 60 * 1000;
const REFUSALS = [401, 403, 429];

const RESERVED_SEGMENTS = new Set([
  "orgs",
  "blog",
  "explore",
  "settings",
  "login",
  "search",
  "about",
  "topics",
  "collections",
  "enterprise",
  "pricing",
  "contact",
  "features",
  "notifications",
  "new",
  "repository",
  "repos",
  "codespaces",
  "sponsors",
  "marketplace",
  "customer-stories",
  "team",
  "terms",
  "privacy",
  "security",
  "site",
  "mobile",
  "top",
  "trending",
  "organizations",
  "repositories",
  "stars",
]);

const _limit = (value, usual, most) => {
  const number = parseInt(value || usual, 10);
  return Number.isFinite(number) ? Math.max(1, Math.min(most, number)) : usual;
};

const _segmentsOf = (address) => {
  const url = URL.parse(String(address || "").trim());
  if (url?.hostname.replace(/^www\./, "") !== GITHUB_HOST) return [];
  return url.pathname.split("/").filter(Boolean);
};

const _mentioned = (results) => {
  const repos = new Map();
  const users = new Map();
  for (const result of results ?? []) {
    const [owner, repo] = _segmentsOf(result?.url);
    if (!owner || RESERVED_SEGMENTS.has(owner.toLowerCase())) continue;
    if (repo) repos.set(`${owner}/${repo}`.toLowerCase(), { owner, repo });
    else users.set(owner.toLowerCase(), owner);
  }
  return { repos: [...repos.values()], users: [...users.values()] };
};

const _ask = async (kind, names, ctx, refusals) => {
  const path = [kind, ...names].map(encodeURIComponent).join("/");
  const cache = ctx.useCache("api", CACHE_TTL_MS);
  const key = path.toLowerCase();
  const hit = await cache.get(key);
  if (hit) return hit;

  const headers = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "degoog-github-slot/1.0",
  };
  const token = ctx.settings.apiToken.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await ctx.fetch(`${GITHUB_API}/${path}`, { headers });
  if (!res.ok) {
    if (REFUSALS.includes(res.status)) refusals.add(res.status);
    return null;
  }
  const data = await res.json();
  await cache.set(key, data);
  return data;
};

const _formatCount = (n) => {
  if (n == null || !Number.isFinite(n)) return "0";
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
};

const Heading = ({ image, letter, round, name, under, children }) => (
  <span class="gh-head">
    <Image
      class="gh-avatar"
      src={image}
      round={round}
      width={40}
      height={40}
      fallback={letter}
      aria-hidden="true"
    />
    <span class="gh-names">
      <span>{name}</span>
      {under && <small>{under}</small>}
    </span>
    {children}
  </span>
);

const Repo = ({ owner, repo, data }, ctx) => (
  <Card
    class="gh-card"
    href={data.html_url || `https://github.com/${owner}/${repo}`}
    title={
      <Heading
        image={data.owner?.avatar_url}
        letter={owner.charAt(0)}
        name={data.full_name || `${owner}/${repo}`}
        under={data.language}
      >
        <Badge>
          <Icon name="star" label={ctx.t("github-slot.stars")} />{" "}
          {_formatCount(data.stargazers_count)}
        </Badge>
      </Heading>
    }
  >
    {data.description && (
      <p class="gh-desc">
        <small>{data.description.slice(0, 160)}</small>
      </p>
    )}
  </Card>
);

const User = ({ login, data }, ctx) => (
  <Card
    class="gh-card"
    href={data.html_url || `https://github.com/${login}`}
    title={
      <Heading
        image={data.avatar_url}
        letter={(data.login || "?").charAt(0)}
        name={data.name || data.login}
        under={`@${data.login}`}
        round
      />
    }
  >
    {data.bio && (
      <p class="gh-desc">
        <small>{data.bio.slice(0, 120)}</small>
      </p>
    )}
    <p>
      <Badge>
        {ctx.t("github-slot.repos", { count: _formatCount(data.public_repos) })}
      </Badge>{" "}
      <Badge>
        {ctx.t("github-slot.followers", {
          count: _formatCount(data.followers),
        })}
      </Badge>
    </p>
  </Card>
);

const Section = ({ title, children }) => (
  <>
    <h4>{title}</h4>
    <Grid scroll label={title}>
      {children}
    </Grid>
  </>
);

export default extension({
  name: "GitHub",
  description:
    "When search results include GitHub repos or users, shows styled info above results.",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "apiToken",
      label: "GitHub API token",
      type: "password",
      secret: true,
      placeholder: "Optional, for higher rate limit",
      description:
        "Personal access token (optional). Without it, API is limited to 60 requests/hour.",
    },
    {
      key: "maxRepos",
      label: "Max repos to show",
      type: "text",
      placeholder: "3",
      description: "Maximum number of repo cards to display (1–5).",
    },
    {
      key: "maxUsers",
      label: "Max users to show",
      type: "text",
      placeholder: "2",
      description: "Maximum number of user cards to display (1–3).",
    },
  ],
  slot: {
    position: "above-results",
    waitForResults: true,
    trigger: () => true,
    execute: async (_query, ctx) => {
      const mentioned = _mentioned(ctx.results);
      const refusals = new Set();
      const [repos, users] = await Promise.all([
        Promise.all(
          mentioned.repos
            .slice(0, _limit(ctx.settings.maxRepos, 3, 5))
            .map(async ({ owner, repo }) => {
              const data = await _ask("repos", [owner, repo], ctx, refusals);
              return data && <Repo owner={owner} repo={repo} data={data} />;
            }),
        ),
        Promise.all(
          mentioned.users
            .slice(0, _limit(ctx.settings.maxUsers, 2, 3))
            .map(async (login) => {
              const data = await _ask("users", [login], ctx, refusals);
              return data && <User login={login} data={data} />;
            }),
        ),
      ]);
      if (refusals.size) {
        console.warn(
          `[github-slot] GitHub answered ${[...refusals]}, check the API token and its hourly limit`,
        );
      }
      const repoCards = repos.filter(Boolean);
      const userCards = users.filter(Boolean);
      if (!repoCards.length && !userCards.length) return null;
      return {
        title: "GitHub",
        html: (
          <>
            {repoCards.length > 0 && (
              <Section title={ctx.t("github-slot.repositories")}>
                {repoCards}
              </Section>
            )}
            {userCards.length > 0 && (
              <Section title={ctx.t("github-slot.users")}>{userCards}</Section>
            )}
          </>
        ),
      };
    },
  },
});
