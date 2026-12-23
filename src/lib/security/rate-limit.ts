/**
 * In-memory sliding window rate limiter (zero external dependency).
 * Can be backed by Redis in multi-replica production deployments.
 */

type Bucket = {
  timestamps: number[];
};

const globalStore = globalThis as unknown as {
  __aegisRateLimit?: Map<string, Bucket>;
};

function getStore(): Map<string, Bucket> {
  if (!globalStore.__aegisRateLimit) {
    globalStore.__aegisRateLimit = new Map();
  }
  return globalStore.__aegisRateLimit;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
  retryAfterSec: number;
}

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): RateLimitResult {
  const store = getStore();
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, bucket);
    return {
      allowed: false,
      count: bucket.timestamps.length,
      remaining: 0,
      retryAfterSec,
    };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);

  // Opportunistic cleanup to keep memory bounded
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (v.timestamps.every((t) => t <= cutoff)) store.delete(k);
    }
  }

  return {
    allowed: true,
    count: bucket.timestamps.length,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}

export function resetRateLimit(key: string) {
  getStore().delete(key);
}
