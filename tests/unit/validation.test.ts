import assert from "node:assert/strict";
import test from "node:test";
import {
  enforceInsightEvidence,
  sanitizeIncomingInsights,
  sanitizeIncomingRecords,
  validateEvidenceIds,
} from "../../lib/schemas/validation.ts";
import type { EvidenceInsight } from "../../types/index.ts";

test("validateEvidenceIds strips fabricated IDs and deduplicates valid IDs", () => {
  const allowed = new Set(["EV-001", "EV-003"]);
  const result = validateEvidenceIds(["ev-001", "EV-999", "EV-001", "EV-003", "FAKE"], allowed);
  assert.deepEqual(result.valid, ["EV-001", "EV-003"]);
  assert.deepEqual(result.invalid, ["EV-999", "FAKE"]);
});

test("enforceInsightEvidence flags insufficient evidence when all IDs are invalid", () => {
  const insight: EvidenceInsight = {
    id: "IN-1",
    section: "patterns",
    title: "Hallucinated pattern",
    summary: "Claims things with no real record.",
    evidenceIds: ["EV-404"],
    confidence: "high",
    insufficientEvidence: false,
  };
  const checked = enforceInsightEvidence(insight, new Set(["EV-001"]));
  assert.deepEqual(checked.evidenceIds, []);
  assert.deepEqual(checked.invalidEvidenceIds, ["EV-404"]);
  assert.equal(checked.insufficientEvidence, true);
  assert.equal(checked.confidence, "insufficient");
});

test("sanitizeIncomingRecords normalizes categories, clamps scales, and drops empty entries", () => {
  const cleaned = sanitizeIncomingRecords([
    {
      id: "ev-010",
      date: "2026-05-01",
      title: "Focus block",
      content: "Deep work.",
      category: "invalid-cat",
      mood: 99,
      energy: 4.4,
      isPrivate: 1,
    },
    { id: "ev-011", title: "   ", content: "   " },
  ]);

  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0]?.id, "EV-010");
  assert.equal(cleaned[0]?.category, "other");
  assert.equal(cleaned[0]?.mood, undefined);
  assert.equal(cleaned[0]?.energy, 4);
  assert.equal(cleaned[0]?.isPrivate, true);
});

test("sanitizeIncomingInsights rejects malformed entries and strips unknown evidence IDs", () => {
  const insights = sanitizeIncomingInsights(
    [
      null,
      { id: "x", section: "patterns", title: "", summary: "blank title" },
      {
        id: "pattern-1",
        section: "patterns",
        title: "Grounded pattern",
        summary: "Supported by one source.",
        evidenceIds: ["EV-001", "EV-999"],
        confidence: "high",
      },
    ],
    new Set(["EV-001"])
  );

  assert.equal(insights.length, 1);
  assert.deepEqual(insights[0]?.evidenceIds, ["EV-001"]);
});
