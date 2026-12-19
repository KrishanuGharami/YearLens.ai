import type { EvidenceInsight, YearRecord } from "../../types/index.ts";

/**
 * Deterministic privacy snapshot signature used to detect privacy state changes
 * and invalidate previously generated Year Stories.
 */
export function computePrivacySnapshot(records: YearRecord[]): string {
  return [...records]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((r) => `${r.id}:${r.isPrivate ? "1" : "0"}`)
    .join("|");
}

/**
 * Strictly excludes private records, insights citing private/unknown records,
 * and insights mentioning private record IDs in prose. Chat history is never accepted.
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
      continue;
    }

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

  return {
    publicRecords,
    excludedPrivateRecords,
    safeInsights,
    excludedInsights,
  };
}

/**
 * Neutralizes prompt-injection delimiter tags and caps untrusted text length.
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
 * Serializes records as delimiter-isolated lines for Gemini prompts.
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
