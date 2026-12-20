const ADMIN_USAGE_URL = "https://api.search.brave.com/admin/v1/usage";

const CACHE_TTL = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10000;

let cache = null;

const mapError = (status) => {
  if (status === 401) {
    return { error: "Invalid or expired admin key.", status: 502 };
  }
  if (status === 403) {
    return {
      error: "Admin key lacks the usage:read scope.",
      status: 502,
    };
  }
  if (status === 422) {
    return { error: "Invalid usage query parameters.", status: 400 };
  }
  if (status === 429) {
    return { error: "Brave admin rate limit reached.", status: 503 };
  }
  if (status === 503) {
    return { error: "Brave admin API is temporarily overloaded.", status: 503 };
  }
  return { error: `Brave admin error (HTTP ${status}).`, status: 502 };
};

export const currentMonthRangeUtc = (now = new Date()) => {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  );

  return {
    startingAt: start.toISOString().replace(".000Z", "Z"),
    endingAt: end.toISOString().replace(".000Z", "Z"),
  };
};

export async function fetchMonthlyUsage({ adminKey, doFetch = fetch }) {
  const { startingAt, endingAt } = currentMonthRangeUtc();
  const cacheKey = `${adminKey}:${startingAt}`;

  if (cache?.key === cacheKey && Date.now() - cache.time < CACHE_TTL) {
    return cache.value;
  }

  const params = new URLSearchParams({
    starting_at: startingAt,
    bucket_width: "1mo",
    group_by: "plan_id",
    limit: "1",
  });

  const response = await doFetch(`${ADMIN_USAGE_URL}?${params}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${adminKey}`,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) return mapError(response.status);

  const data = await response.json();
  const buckets = data?.data ?? [];
  const plans = data?.plans ?? {};

  let totalRequests = 0;
  const byPlan = {};

  for (const bucket of buckets) {
    for (const row of bucket?.results ?? []) {
      const requests = row?.requests ?? 0;
      totalRequests += requests;

      if (row?.plan_id) {
        byPlan[row.plan_id] = (byPlan[row.plan_id] ?? 0) + requests;
      }
    }
  }

  const planDetails = Object.entries(byPlan).map(([planId, requests]) => ({
    planId,
    name: plans?.[planId]?.name ?? null,
    billingModel: plans?.[planId]?.billing_model ?? null,
    billedOn: plans?.[planId]?.billed_on ?? [],
    requests,
  }));

  const value = {
    periodStart: buckets[0]?.starting_at ?? startingAt,
    periodEnd: buckets[0]?.ending_at ?? endingAt,
    month: startingAt.slice(0, 7),
    totalRequests,
    plans: planDetails,
    dataRefreshedAt: data?.data_refreshed_at ?? null,
  };

  cache = { key: cacheKey, time: Date.now(), value };
  return value;
}
