import type { EvidenceInsight, YearRecord } from "./types.ts";

/**
 * Normalizes and validates evidence IDs strictly against known source record IDs.
 * Any fabricated or unknown ID is stripped and tracked in `invalid`.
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
 * Validates an insight's evidence IDs and downgrades confidence / marks insufficient
 * if zero valid source record IDs remain.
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
 * Deterministic privacy snapshot signature used to detect any privacy state changes
 * and invalidate previously generated Year Stories.
 */
export function computePrivacySnapshot(records: YearRecord[]): string {
  const pairs = [...records]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((r) => `${r.id}:${r.isPrivate ? "1" : "0"}`);
  return pairs.join("|");
}

/**
 * Filters records and derived insights for shareable Year Story generation.
 * Strictly excludes:
 * - Any record marked `isPrivate === true`
 * - Any derived insight citing at least one private record (or unknown record)
 * - Always excludes unfiltered chat history (caller must never pass it).
 */
export function filterForPublicStory(
  records: YearRecord[],
  insights: EvidenceInsight[] = []
): {
  publicRecords: YearRecord[];
  excludedPrivateRecords: YearRecord[];
  safeInsights: EvidenceInsight[];
  excludedInsights: EvidenceInsight[];
} {
  const publicRecords: YearRecord[] = [];
  const excludedPrivateRecords: YearRecord[] = [];
  const privateIds = new Set<string>();
  const publicIds = new Set<string>();

  for (const record of records) {
    if (record.isPrivate) {
      excludedPrivateRecords.push(record);
      privateIds.add(record.id.trim().toUpperCase());
    } else {
      publicRecords.push(record);
      publicIds.add(record.id.trim().toUpperCase());
    }
  }

  const safeInsights: EvidenceInsight[] = [];
  const excludedInsights: EvidenceInsight[] = [];

  for (const insight of insights) {
    const refs = (insight.evidenceIds ?? []).map((id) => id.trim().toUpperCase());
    const citesPrivate = refs.some((id) => privateIds.has(id));
    const hasOnlyPublicOrEmpty = refs.every((id) => publicIds.has(id));

    if (citesPrivate || !hasOnlyPublicOrEmpty) {
      excludedInsights.push(insight);
    } else {
      // Also exclude insights that explicitly mention a private record ID in text
      const textBlob = `${insight.title} ${insight.summary} ${insight.caveat ?? ""}`.toUpperCase();
      let mentionsPrivateId = false;
      for (const privId of privateIds) {
        if (privId && textBlob.includes(privId)) {
          mentionsPrivateId = true;
          break;
        }
      }
      if (mentionsPrivateId) {
        excludedInsights.push(insight);
      } else {
        safeInsights.push(insight);
      }
    }
  }

  return {
    publicRecords,
    excludedPrivateRecords,
    safeInsights,
    excludedInsights,
  };
}

/**
 * Sanitizes untrusted user-supplied text to mitigate prompt injection delimiters
 * and prevent excessively large payloads from reaching Gemini.
 */
export function sanitizeForPrompt(text: string, maxLength = 2000): string {
  return text
    .replaceAll("\u0000", "")
    .replaceAll("</evidence_records>", "[/evidence_records]")
    .replaceAll("<evidence_records>", "[evidence_records]")
    .replaceAll("</user_input>", "[/user_input]")
    .replaceAll("<user_input>", "[user_input]")
    .replaceAll("</derived_insights>", "[/derived_insights]")
    .replaceAll("<derived_insights>", "[derived_insights]")
    .trim()
    .slice(0, maxLength);
}

/**
 * Formats records as compact, delimiter-isolated untrusted data lines for Gemini.
 */
export function serializeRecordsForPrompt(records: YearRecord[], maxRecords = 120): string {
  return records
    .slice(0, maxRecords)
    .map((r) => {
      const meta = [
        `id=${sanitizeForPrompt(r.id, 32)}`,
        `date=${sanitizeForPrompt(r.date, 32)}`,
        `month=${sanitizeForPrompt(r.month, 16)}`,
        `category=${sanitizeForPrompt(r.category, 24)}`,
      ];
      if (typeof r.mood === "number") meta.push(`mood=${r.mood}/5`);
      if (typeof r.energy === "number") meta.push(`energy=${r.energy}/5`);
      const title = sanitizeForPrompt(r.title, 120);
      const body = sanitizeForPrompt(r.content, 600);
      return `[${meta.join(" | ")}] ${title}: ${body}`;
    })
    .join("\n");
}

/**
 * Validates whether a record array is safe for processing.
 */
export function sanitizeIncomingRecords(raw: unknown): YearRecord[] {
  if (!Array.isArray(raw)) return [];
  const validCategories = new Set([
    "journal",
    "calendar",
    "work",
    "health",
    "habit",
    "finance",
    "social",
    "other",
  ]);
  const validSources = new Set(["csv", "txt", "json", "ics", "paste", "demo"]);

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
        typeof item.category === "string" && validCategories.has(item.category)
          ? (item.category as YearRecord["category"])
          : "other";
      const source =
        typeof item.source === "string" && validSources.has(item.source)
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

export function extractMonth(dateStr: string): string {
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;
  const parsed = Date.parse(dateStr);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  return "Unknown";
}
