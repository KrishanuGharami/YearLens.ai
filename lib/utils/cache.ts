import { createHash } from "node:crypto";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Deterministic SHA-256 key builder for scoped caching and request deduplication.
 * Callers must include privacy snapshot / action / normalized data so entries are
 * never shared across different inputs or privacy states.
 */
export function buildScopedCacheKey(namespace: string, payload: unknown): string {
  const serialized = JSON.stringify(payload);
  const digest = createHash("sha256").update(serialized).digest("hex");
  return `${namespace}:${digest}`;
}

/**
 * Bounded LRU cache with TTL expiry. Evicts least-recently-used entries when
 * `maxEntries` is exceeded so memory usage stays strictly capped.
 */
export class BoundedTtlCache<T> {
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(maxEntries = 32, ttlMs = 5 * 60_000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string, now = Date.now()): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh insertion order for LRU behavior.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, now = Date.now()): void {
    this.store.delete(key);
    this.store.set(key, { value, expiresAt: now + this.ttlMs });
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/**
 * Deduplicates concurrent identical async calls so double-clicks or parallel
 * callers share a single upstream Gemini request.
 */
export class InFlightDeduplicator<T> {
  private readonly inflight = new Map<string, Promise<T>>();

  run(key: string, factory: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) return existing;

    const promise = factory().finally(() => {
      this.inflight.delete(key);
    });
    this.inflight.set(key, promise);
    return promise;
  }

  get size(): number {
    return this.inflight.size;
  }
}
