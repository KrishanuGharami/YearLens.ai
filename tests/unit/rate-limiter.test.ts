import assert from "node:assert/strict";
import test from "node:test";
import {
  getClientKey,
  SlidingWindowRateLimiter,
} from "../../lib/security/rate-limiter.ts";

test("SlidingWindowRateLimiter allows within window, blocks excess, and resets after expiry", () => {
  const limiter = new SlidingWindowRateLimiter(2, 10_000);

  const first = limiter.check("client-a", 1_000);
  const second = limiter.check("client-a", 2_000);
  const third = limiter.check("client-a", 3_000);
  const otherClient = limiter.check("client-b", 3_000);
  const afterExpiry = limiter.check("client-a", 12_000);

  assert.equal(first.allowed, true);
  assert.equal(first.remaining, 1);
  assert.equal(second.allowed, true);
  assert.equal(second.remaining, 0);
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSec >= 1);
  assert.equal(otherClient.allowed, true);
  assert.equal(afterExpiry.allowed, true);
});

test("getClientKey uses the address appended by the trusted proxy", () => {
  const first = new Request("https://example.test", {
    headers: { "x-forwarded-for": "spoofed-a, 203.0.113.8" },
  });
  const second = new Request("https://example.test", {
    headers: { "x-forwarded-for": "spoofed-b, 203.0.113.8" },
  });

  assert.equal(getClientKey(first), "203.0.113.8");
  assert.equal(getClientKey(second), "203.0.113.8");
});
