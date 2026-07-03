type Bucket = {
  count: number;
  blockedUntil: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

export function checkRateLimit(key: string, options = { maxAttempts: 5, windowMs: 10 * 60 * 1000, blockMs: 10 * 60 * 1000 }) {
  const now = Date.now();
  const current = buckets.get(key);

  if (current?.blockedUntil && current.blockedUntil > now) {
    return { allowed: false, retryAfterMs: current.blockedUntil - now };
  }

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, blockedUntil: 0, resetAt: now + options.windowMs });
    return { allowed: true, retryAfterMs: 0 };
  }

  current.count += 1;
  if (current.count > options.maxAttempts) {
    current.blockedUntil = now + options.blockMs;
    buckets.set(key, current);
    return { allowed: false, retryAfterMs: options.blockMs };
  }

  buckets.set(key, current);
  return { allowed: true, retryAfterMs: 0 };
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}
