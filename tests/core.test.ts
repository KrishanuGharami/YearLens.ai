import assert from "node:assert/strict";
import test from "node:test";
import {
  computePrivacySnapshot,
  enforceInsightEvidence,
  filterForPublicStory,
  validateEvidenceIds,
} from "../lib/validation.ts";
import { parseCsv, parseIcs, parseJson, parseTxt } from "../lib/parsers.ts";
import type { EvidenceInsight, YearRecord } from "../lib/types.ts";

const sampleRecords: YearRecord[] = [
  {
    id: "EV-001",
    date: "2026-01-10",
    month: "2026-01",
    title: "Morning run",
    content: "Ran 5k and felt great.",
    category: "habit",
    source: "demo",
    sourceName: "demo.csv",
    mood: 5,
    energy: 5,
    isPrivate: false,
  },
  {
    id: "EV-002",
    date: "2026-03-19",
    month: "2026-03",
    title: "Private therapy",
    content: "Discussed burnout privately.",
    category: "health",
    source: "demo",
    sourceName: "private.txt",
    mood: 2,
    energy: 2,
    isPrivate: true,
  },
  {
    id: "EV-003",
    date: "2026-06-03",
    month: "2026-06",
    title: "Promotion",
    content: "Promoted to lead.",
    category: "work",
    source: "demo",
    sourceName: "work.json",
    mood: 5,
    energy: 4,
    isPrivate: false,
  },
];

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

test("filterForPublicStory excludes private records and derived private insights", () => {
  const insights: EvidenceInsight[] = [
    {
      id: "PUBLIC-1",
      section: "achievements",
      title: "Strong year",
      summary: "Consistent running and promotion.",
      evidenceIds: ["EV-001", "EV-003"],
      confidence: "high",
      insufficientEvidence: false,
    },
    {
      id: "MIXED-2",
      section: "challenges",
      title: "Burnout recovery",
      summary: "Recovered after tough March.",
      evidenceIds: ["EV-001", "EV-002"],
      confidence: "medium",
      insufficientEvidence: false,
    },
    {
      id: "LEAK-3",
      section: "blindSpots",
      title: "Mentioned ID in text",
      summary: "See EV-002 for details.",
      evidenceIds: ["EV-001"],
      confidence: "low",
      insufficientEvidence: false,
    },
  ];

  const filtered = filterForPublicStory(sampleRecords, insights);
  assert.deepEqual(filtered.publicRecords.map((r) => r.id), ["EV-001", "EV-003"]);
  assert.deepEqual(filtered.excludedPrivateRecords.map((r) => r.id), ["EV-002"]);
  assert.deepEqual(filtered.safeInsights.map((i) => i.id), ["PUBLIC-1"]);
  assert.deepEqual(filtered.excludedInsights.map((i) => i.id), ["MIXED-2", "LEAK-3"]);
});

test("computePrivacySnapshot changes when any privacy flag toggles", () => {
  const before = computePrivacySnapshot(sampleRecords);
  const toggled = sampleRecords.map((r) =>
    r.id === "EV-001" ? { ...r, isPrivate: true } : r
  );
  const after = computePrivacySnapshot(toggled);
  assert.notEqual(before, after);
});

test("parsers handle CSV, TXT, JSON, and ICS with unique sequential IDs", () => {
  const csv = parseCsv("date,title,content,category,mood\n2026-01-01,Start,Good day,journal,4", "a.csv", 1);
  const json = parseJson('[{"date":"2026-02-02","title":"Launch","content":"Shipped","category":"work"}]', "b.json", 2);
  const ics = parseIcs("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20260303T090000Z\nSUMMARY:All hands\nDESCRIPTION:Big sync\nCLASS:PRIVATE\nEND:VEVENT\nEND:VCALENDAR", "c.ics", 3);
  const txt = parseTxt("2026-04-04: Took a quiet walk\n\nSecond paragraph note", "d.txt", 4);

  assert.equal(csv[0]?.id, "EV-001");
  assert.equal(json[0]?.id, "EV-002");
  assert.equal(ics[0]?.id, "EV-003");
  assert.equal(ics[0]?.isPrivate, true);
  assert.equal(txt[0]?.id, "EV-004");
  assert.equal(txt[1]?.id, "EV-005");
});
