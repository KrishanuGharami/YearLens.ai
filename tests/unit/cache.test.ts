import assert from "node:assert/strict";
import test from "node:test";
import {
  BoundedTtlCache,
  buildScopedCacheKey,
  InFlightDeduplicator,
} from "../../lib/utils/cache.ts";

test("BoundedTtlCache stores, expires by TTL, and evicts LRU entries", () => {
  const cache = new BoundedTtlCache<string>(2, 1000);
  cache.set("a", "first", 0);
  cache.set("b", "second", 0);

  // Access "a" so "b" becomes least-recently-used.
  assert.equal(cache.get("a", 100), "first");
  cache.set("c", "third", 100);

  assert.equal(cache.get("b", 200), undefined);
  assert.equal(cache.get("a", 200), "first");
  assert.equal(cache.get("c", 200), "third");
  // Expire after TTL.
  assert.equal(cache.get("a", 1500), undefined);
});

test("buildScopedCacheKey isolates entries when privacy state differs", () => {
  const keyPublic = buildScopedCacheKey("story", { privacy: "EV-001:0", id: "EV-001" });
  const keyPrivate = buildScopedCacheKey("story", { privacy: "EV-001:1", id: "EV-001" });
  assert.notEqual(keyPublic, keyPrivate);
});

test("InFlightDeduplicator shares a single promise for concurrent identical calls", async () => {
  const deduper = new InFlightDeduplicator<string>();
  let calls = 0;

  const factory = () =>
    new Promise<string>((resolve) => {
      calls += 1;
      setTimeout(() => resolve("ok"), 15);
    });

  const [r1, r2, r3] = await Promise.all([
    deduper.run("same-key", factory),
    deduper.run("same-key", factory),
    deduper.run("same-key", factory),
  ]);

  assert.equal(calls, 1);
  assert.equal(r1, "ok");
  assert.equal(r2, "ok");
  assert.equal(r3, "ok");
  assert.equal(deduper.size, 0);
});
