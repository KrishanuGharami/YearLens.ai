import assert from "node:assert/strict";
import test from "node:test";
import { AiHttpError, fetchWithRetry, generateStructuredJson } from "../../lib/ai/client.ts";
import {
  runAnalyzeService,
  runChatService,
  runStoryService,
} from "../../lib/services/ai.service.ts";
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

test("missing Gemini credentials fail explicitly without returning a generated result", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(
      () => generateStructuredJson("test"),
      (err: unknown) =>
        err instanceof AiHttpError &&
        err.status === 503 &&
        err.code === "MISSING_API_KEY"
    );
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test("malformed Gemini analysis output is rejected rather than filled with placeholders", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }),
      { status: 200 }
    )) as typeof fetch;
  try {
    await assert.rejects(
      () =>
        runAnalyzeService([
          {
            id: "EV-001",
            date: "2026-01-01",
            month: "2026-01",
            title: "Test record",
            content: "A test event.",
            category: "other",
            source: "paste",
            sourceName: "test",
            isPrivate: false,
          },
        ]),
      (err: unknown) =>
        err instanceof AiHttpError &&
        err.status === 502 &&
        err.code === "INVALID_RESPONSE"
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test("chat deduplicates identical Gemini calls but isolates different source records", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  let attempts = 0;
  globalThis.fetch = (async () => {
    attempts += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { parts: [{ text: '{"answer":"Grounded answer","evidenceIds":["EV-001"]}' }] } },
        ],
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  const record = (id: string, content: string): YearRecord => ({
    id,
    date: "2026-01-01",
    month: "2026-01",
    title: "Test record",
    content,
    category: "other",
    source: "paste",
    sourceName: "test",
    isPrivate: false,
  });

  try {
    await Promise.all([
      runChatService([record("EV-001", "First source")], "What happened?", []),
      runChatService([record("EV-001", "First source")], "What happened?", []),
    ]);
    assert.equal(attempts, 1);

    await Promise.all([
      runChatService([record("EV-002", "Different source")], "What happened?", []),
      runChatService([record("EV-002", "Different source")], "What happened?", []),
    ]);
    assert.equal(attempts, 2);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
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

test("fetchWithRetry does not retry an aborted request", async () => {
  let attempts = 0;
  const mockFetch = (async () => {
    attempts += 1;
    throw new DOMException("Request timed out", "TimeoutError");
  }) as typeof fetch;

  await assert.rejects(() =>
    fetchWithRetry("https://example.test", {}, {
      maxRetries: 2,
      baseDelayMs: 5,
      fetchImpl: mockFetch,
    })
  );
  assert.equal(attempts, 1);
});

test("Gemini credentials are sent in a header, not the request URL", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  let requestUrl = "";
  let requestHeaders: HeadersInit | undefined;
  globalThis.fetch = (async (input, init) => {
    requestUrl = String(input);
    requestHeaders = init?.headers;
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"answer":"Grounded","evidenceIds":[]}' }] } }],
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    await generateStructuredJson("test");
    assert.equal(new URL(requestUrl).search, "");
    assert.equal(new Headers(requestHeaders).get("x-goog-api-key"), "test-key");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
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
