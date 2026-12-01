/**
 * Small fixed-window rate limiter.
 *
 * This is intentionally dependency-free and process-local: it is a safety net
 * against accidental floods and casual abuse, not a distributed quota. Buckets
 * are pruned once the window expires, and the map is hard-capped so a hostile
 * client cannot grow it without bound (the previous implementation never
 * evicted entries).
 */
type Bucket = { count: number; reset: number };

const buckets = new Map<string, Bucket>();
const MAX_ENTRIES = 10_000;

function prune(now: number) {
  for (const [key, bucket] of buckets) {
    if (now > bucket.reset) buckets.delete(key);
  }

  // Map preserves insertion order, so dropping from the front removes the
  // oldest keys first.
  if (buckets.size > MAX_ENTRIES) {
    const excess = buckets.size - MAX_ENTRIES;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (++removed >= excess) break;
    }
  }
}

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();

  if (buckets.size > MAX_ENTRIES) prune(now);

  const bucket = buckets.get(key);
  if (!bucket || now > bucket.reset) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return {
      ok: true,
      remaining: limit - 1,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (bucket.count >= limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.reset - now) / 1000)),
    };
  }

  bucket.count += 1;
  return {
    ok: true,
    remaining: limit - bucket.count,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.reset - now) / 1000)),
  };
}

/** Best-effort client IP for rate-limit keys (proxy-aware). */
export function clientIpFromHeaders(headerList: Headers): string {
  return (
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip")?.trim() ||
    "local"
  );
}
