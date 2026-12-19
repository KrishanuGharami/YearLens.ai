export const MAX_REQUEST_BYTES = 512 * 1024; // 512 KB API body limit
export const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB upload file limit

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

interface Bucket {
  timestamps: number[];
}

const MAX_TRACKED_CLIENTS = 500;

/**
 * Sliding-window in-memory rate limiter keyed by client identifier.
 * Bounded to prevent unbounded memory growth under rotating client IPs.
 */
export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, Bucket>();

  constructor(maxRequests = 20, windowMs = 60_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const existing = this.buckets.get(key);
    const active = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, { timestamps: active });
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    active.push(now);
    // Refresh insertion order for simple LRU eviction.
    this.buckets.delete(key);
    this.buckets.set(key, { timestamps: active });

    if (this.buckets.size > MAX_TRACKED_CLIENTS) {
      const firstKey = this.buckets.keys().next().value;
      if (firstKey !== undefined) this.buckets.delete(firstKey);
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSec: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

export const defaultAiRateLimiter = new SlidingWindowRateLimiter(20, 60_000);

/**
 * Extracts a safe client identifier from incoming HTTP headers without trusting
 * malformed strings or logging sensitive user data.
 */
export function getClientKey(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    // The trusted edge proxy must append the address it observed. Using the
    // rightmost entry prevents callers from rotating a spoofed leftmost value.
    const observed = forwarded.split(",").at(-1)?.trim();
    if (observed) return observed.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : "local";
}
