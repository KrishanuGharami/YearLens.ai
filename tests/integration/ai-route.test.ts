import assert from "node:assert/strict";
import test from "node:test";
import { AiHttpError, fetchWithRetry } from "../../lib/ai/client.ts";
import { runStoryService } from "../../lib/services/ai.service.ts";
import { parseCsv, parseJson, parseUploadedFile } from "../../lib/services/parser.service.ts";
import type { YearRecord } from "../../types/index.ts";

test("runStoryService rejects when all records are private", async () => {
  const privateOnly: YearRecord[] = [
    {
      id: "EV-001",
      date: "2026-03-01",
      month: "2026-03",
      title: "Private note",
      content: "Do not share.",
      category: "journal",
      source: "paste",
      sourceName: "note.txt",
      isPrivate: true,
    },
  ];

  await assert.rejects(
    () => runStoryService(privateOnly, []),
    (err: unknown) =>
      err instanceof AiHttpError &&
      err.status === 400 &&
      err.code === "NO_PUBLIC_RECORDS"
  );
});

test("fetchWithRetry retries transient 503 responses and succeeds", async () => {
  let attempts = 0;
  const mockFetch = (async () => {
    attempts += 1;
    if (attempts === 1) {
      return new Response("busy", { status: 503 });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  const res = await fetchWithRetry("https://example.test", {}, {
    maxRetries: 2,
    baseDelayMs: 5,
    fetchImpl: mockFetch,
  });

  assert.equal(res.status, 200);
  assert.equal(attempts, 2);
});

test("fetchWithRetry does not retry non-transient 400 responses", async () => {
  let attempts = 0;
  const mockFetch = (async () => {
    attempts += 1;
    return new Response("bad request", { status: 400 });
  }) as typeof fetch;

  const res = await fetchWithRetry("https://example.test", {}, {
    maxRetries: 2,
    baseDelayMs: 5,
    fetchImpl: mockFetch,
  });

  assert.equal(res.status, 400);
  assert.equal(attempts, 1);
});

test("parsers handle unseen edge cases: quoted CSV commas, wrapped JSON, and unsupported extension", () => {
  const csv = parseCsv(
    'date,title,content,category,mood,energy\n2026-07-04,"Rest, reset","Long hike, zero screens",health,5,4',
    "unseen.csv",
    1
  );
  assert.equal(csv[0]?.title, "Rest, reset");
  assert.equal(csv[0]?.content, "Long hike, zero screens");
  assert.equal(csv[0]?.energy, 4);

  const wrapped = parseJson(
    '{"records":[{"date":"2026-09-12","summary":"Mentored team","notes":"Great energy","category":"work"}]}',
    "wrapped.json",
    2
  );
  assert.equal(wrapped[0]?.id, "EV-002");
  assert.equal(wrapped[0]?.content, "Great energy");

  assert.throws(() => parseUploadedFile("bad.exe", "binary", 1), /Unsupported file format/);
});
