import type { AiAction, EvidenceInsight, YearRecord } from "../../types/index.ts";
import { extractMonth } from "../utils/date.ts";

export const VALID_ACTIONS = new Set<AiAction>([
  "analyze",
  "chat",
  "challenge",
  "plan",
  "story",
]);

const VALID_CATEGORIES = new Set([
  "journal",
  "calendar",
  "work",
  "health",
  "habit",
  "finance",
  "social",
  "other",
]);

const VALID_SOURCES = new Set(["csv", "txt", "json", "ics", "paste", "demo"]);
const VALID_SECTIONS = new Set([
  "patterns",
  "achievements",
  "challenges",
  "turningPoints",
  "blindSpots",
]);

/**
 * Validates candidate evidence IDs strictly against known source record IDs.
 * Unknown or fabricated IDs are stripped and returned separately.
 */
export function validateEvidenceIds(
  candidateIds: unknown,
  allowedIds: Set<string>
): { valid: string[]; invalid: string[] } {
  if (!Array.isArray(candidateIds)) {
    return { valid: [], invalid: [] };
  }

  const validSet = new Set<string>();
  const invalidSet = new Set<string>();

  for (const raw of candidateIds) {
    if (typeof raw !== "string") continue;
    const cleaned = raw.trim().toUpperCase();
    if (!cleaned) continue;
    if (allowedIds.has(cleaned)) {
      validSet.add(cleaned);
    } else {
      invalidSet.add(cleaned);
    }
  }

  return {
    valid: Array.from(validSet),
    invalid: Array.from(invalidSet),
  };
}

/**
 * Enforces verified evidence IDs on an insight and downgrades confidence to
 * "insufficient" if zero verified source record IDs remain.
 */
export function enforceInsightEvidence(
  insight: EvidenceInsight,
  allowedIds: Set<string>
): EvidenceInsight {
  const { valid, invalid } = validateEvidenceIds(insight.evidenceIds, allowedIds);
  const noValidEvidence = valid.length === 0;
  const insufficientEvidence = Boolean(insight.insufficientEvidence) || noValidEvidence;

  return {
    ...insight,
    evidenceIds: valid,
    invalidEvidenceIds: invalid.length > 0 ? invalid : undefined,
    insufficientEvidence,
    confidence: noValidEvidence ? "insufficient" : insight.confidence,
    caveat: noValidEvidence
      ? insight.caveat ||
        "Insufficient verified evidence: cited records were missing or excluded."
      : insight.caveat,
  };
}

/**
 * Validates and normalizes incoming record payloads on the server.
 */
export function sanitizeIncomingRecords(raw: unknown): YearRecord[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .slice(0, 200)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, idx) => {
      const id =
        typeof item.id === "string" && item.id.trim()
          ? item.id.trim().toUpperCase().slice(0, 32)
          : `EV-${String(idx + 1).padStart(3, "0")}`;
      const date = typeof item.date === "string" ? item.date.trim().slice(0, 32) : "";
      const month =
        typeof item.month === "string" && item.month.trim()
          ? item.month.trim().slice(0, 16)
          : extractMonth(date);
      const category =
        typeof item.category === "string" && VALID_CATEGORIES.has(item.category)
          ? (item.category as YearRecord["category"])
          : "other";
      const source =
        typeof item.source === "string" && VALID_SOURCES.has(item.source)
          ? (item.source as YearRecord["source"])
          : "paste";
      const mood =
        typeof item.mood === "number" && item.mood >= 1 && item.mood <= 5
          ? Math.round(item.mood)
          : undefined;
      const energy =
        typeof item.energy === "number" && item.energy >= 1 && item.energy <= 5
          ? Math.round(item.energy)
          : undefined;

      return {
        id,
        date: date || "Unknown",
        month,
        title: typeof item.title === "string" ? item.title.slice(0, 160) : "Untitled",
        content: typeof item.content === "string" ? item.content.slice(0, 2000) : "",
        category,
        source,
        sourceName: typeof item.sourceName === "string" ? item.sourceName.slice(0, 100) : "upload",
        mood,
        energy,
        isPrivate: Boolean(item.isPrivate),
      };
    })
    .filter((r) => r.content.trim().length > 0 || r.title.trim().length > 0);
}

export function sanitizeIncomingInsights(
  raw: unknown,
  allowedIds: Set<string>
): EvidenceInsight[] {
  if (!Array.isArray(raw)) return [];

  return raw.slice(0, 12).flatMap((item): EvidenceInsight[] => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" ||
      typeof candidate.section !== "string" ||
      !VALID_SECTIONS.has(candidate.section) ||
      typeof candidate.title !== "string" ||
      typeof candidate.summary !== "string" ||
      !candidate.title.trim() ||
      !candidate.summary.trim()
    ) {
      return [];
    }

    const confidence =
      typeof candidate.confidence === "string" &&
      ["high", "medium", "low", "insufficient"].includes(candidate.confidence)
        ? (candidate.confidence as EvidenceInsight["confidence"])
        : "insufficient";
    const { valid } = validateEvidenceIds(candidate.evidenceIds, allowedIds);
    return [{
      id: candidate.id.slice(0, 32),
      section: candidate.section as EvidenceInsight["section"],
      title: candidate.title.trim().slice(0, 160),
      summary: candidate.summary.trim().slice(0, 800),
      evidenceIds: valid,
      confidence,
      insufficientEvidence: Boolean(candidate.insufficientEvidence) || valid.length === 0,
      ...(typeof candidate.caveat === "string"
        ? { caveat: candidate.caveat.trim().slice(0, 400) }
        : {}),
    }];
  });
}
