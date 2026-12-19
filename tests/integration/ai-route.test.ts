import assert from "node:assert/strict";
import test from "node:test";
import { AiHttpError } from "../../lib/ai/client.ts";
import { runStoryService } from "../../lib/services/ai.service.ts";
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
