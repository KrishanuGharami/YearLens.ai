import type {
  AnalysisResult,
  EvidenceInsight,
  FutureGoal,
  FuturePlan,
  InsightSection,
  YearRecord,
  YearStory,
} from "../../types/index.ts";
import { AiHttpError, generateStructuredJson } from "../ai/client.ts";
import {
  buildAnalyzePrompt,
  buildChallengePrompt,
  buildChatPrompt,
  buildPlanPrompt,
  buildStoryPrompt,
} from "../ai/prompts.ts";
import {
  enforceInsightEvidence,
  validateEvidenceIds,
} from "../schemas/validation.ts";
import {
  computePrivacySnapshot,
  filterForPublicStory,
  sanitizeForPrompt,
} from "../security/privacy.ts";
import {
  BoundedTtlCache,
  buildScopedCacheKey,
  InFlightDeduplicator,
} from "../utils/cache.ts";

// Bounded, TTL-scoped caches & in-flight deduplicators prevent duplicate Gemini calls.
// Every key hashes full record contents and privacy state so stale or private data
// is never served after any edit or privacy toggle.
const analyzeCache = new BoundedTtlCache<AnalysisResult>(32, 5 * 60_000);
const planCache = new BoundedTtlCache<FuturePlan>(32, 5 * 60_000);
const storyCache = new BoundedTtlCache<YearStory>(32, 5 * 60_000);
const inflightRequests = new InFlightDeduplicator<unknown>();

function requiredText(
  value: unknown,
  field: string,
  action: string
): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new AiHttpError(
      `Gemini returned an incomplete ${action} response (${field} is missing). Please retry.`,
      502,
      "INVALID_RESPONSE"
    );
  }
  return value.trim();
}

function requiredArray(value: unknown, field: string, action: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new AiHttpError(
      `Gemini returned an incomplete ${action} response (${field} is missing). Please retry.`,
      502,
      "INVALID_RESPONSE"
    );
  }
  return value;
}

export function clearAiCaches(): void {
  analyzeCache.clear();
  planCache.clear();
  storyCache.clear();
}

function normalizeInsights(
  rawList: unknown,
  section: InsightSection,
  allowedIds: Set<string>
): EvidenceInsight[] {
  return requiredArray(rawList, section, "analysis").slice(0, 6).map((item, idx) => {
    const obj = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const rawConf = typeof obj.confidence === "string" ? obj.confidence : "medium";
    const confidence = ["high", "medium", "low", "insufficient"].includes(rawConf)
      ? (rawConf as EvidenceInsight["confidence"])
      : "medium";
    const insight: EvidenceInsight = {
      id: `${section.toUpperCase().slice(0, 3)}-${idx + 1}`,
      section,
      title: requiredText(obj.title, `${section} insight title`, "analysis"),
      summary: requiredText(obj.summary, `${section} insight summary`, "analysis"),
      evidenceIds: Array.isArray(obj.evidenceIds)
        ? obj.evidenceIds.filter((x): x is string => typeof x === "string")
        : [],
      confidence,
      insufficientEvidence: Boolean(obj.insufficientEvidence),
      caveat:
        typeof obj.caveat === "string" && obj.caveat.trim()
          ? obj.caveat.trim()
          : undefined,
    };
    return enforceInsightEvidence(insight, allowedIds);
  });
}

export async function runAnalyzeService(records: YearRecord[]): Promise<AnalysisResult> {
  const cacheKey = buildScopedCacheKey("analyze", {
    privacy: computePrivacySnapshot(records),
    records,
  });
  const cached = analyzeCache.get(cacheKey);
  if (cached) return cached;

  return inflightRequests.run(cacheKey, async () => {
    const allowedIds = new Set(records.map((r) => r.id));
    const raw = await generateStructuredJson(buildAnalyzePrompt(records));

    const result: AnalysisResult = {
      overview: requiredText(raw.overview, "overview", "analysis"),
      insufficientDataAreas: requiredArray(
        raw.insufficientDataAreas,
        "insufficientDataAreas",
        "analysis"
      ).filter((x): x is string => typeof x === "string").slice(0, 8),
      patterns: normalizeInsights(raw.patterns, "patterns", allowedIds),
      achievements: normalizeInsights(raw.achievements, "achievements", allowedIds),
      challenges: normalizeInsights(raw.challenges, "challenges", allowedIds),
      turningPoints: normalizeInsights(raw.turningPoints, "turningPoints", allowedIds),
      blindSpots: normalizeInsights(raw.blindSpots, "blindSpots", allowedIds),
      generatedAt: new Date().toISOString(),
      recordCountUsed: records.length,
    };
    analyzeCache.set(cacheKey, result);
    return result;
  }) as Promise<AnalysisResult>;
}

export async function runChatService(
  records: YearRecord[],
  question: string,
  chatHistory: Array<{ role: "user" | "assistant"; content: string }>
) {
  const dedupeKey = buildScopedCacheKey("chat", {
    records,
    privacy: computePrivacySnapshot(records),
    question,
    chatHistory: chatHistory.slice(-6),
  });

  return inflightRequests.run(dedupeKey, async () => {
    const allowedIds = new Set(records.map((r) => r.id));
    const raw = await generateStructuredJson(
      buildChatPrompt(records, question, chatHistory)
    );
    const answer = requiredText(raw.answer, "answer", "chat");
    const { valid, invalid } = validateEvidenceIds(raw.evidenceIds, allowedIds);
    const insufficientEvidence = Boolean(raw.insufficientEvidence) || valid.length === 0;

    return {
      answer,
      evidenceIds: valid,
      invalidEvidenceIds: invalid.length > 0 ? invalid : undefined,
      insufficientEvidence,
      note:
        typeof raw.note === "string" && raw.note.trim()
          ? raw.note.trim()
          : valid.length === 0
            ? "No verified source record IDs matched this answer."
            : undefined,
    };
  }) as Promise<{
    answer: string;
    evidenceIds: string[];
    invalidEvidenceIds?: string[];
    insufficientEvidence: boolean;
    note?: string;
  }>;
}

export async function runChallengeService(
  records: YearRecord[],
  insight: EvidenceInsight,
  challengeText: string
): Promise<EvidenceInsight> {
  const dedupeKey = buildScopedCacheKey("challenge", {
    records,
    privacy: computePrivacySnapshot(records),
    insight,
    challengeText,
  });

  return inflightRequests.run(dedupeKey, async () => {
    const allowedIds = new Set(records.map((r) => r.id));
    const raw = await generateStructuredJson(
      buildChallengePrompt(records, insight, challengeText)
    );

    const revisedBase: EvidenceInsight = {
      id: insight.id,
      section: insight.section,
      title: requiredText(raw.title, "title", "challenge"),
      summary: requiredText(raw.summary, "summary", "challenge"),
      evidenceIds: Array.isArray(raw.evidenceIds)
        ? raw.evidenceIds.filter((x): x is string => typeof x === "string")
        : [],
      confidence:
        typeof raw.confidence === "string" &&
        ["high", "medium", "low", "insufficient"].includes(raw.confidence)
          ? (raw.confidence as EvidenceInsight["confidence"])
          : "medium",
      insufficientEvidence: Boolean(raw.insufficientEvidence),
      caveat: typeof raw.caveat === "string" ? raw.caveat.trim() : undefined,
      revisedFrom: insight.summary,
      userChallenge: sanitizeForPrompt(challengeText, 400),
    };

    return enforceInsightEvidence(revisedBase, allowedIds);
  }) as Promise<EvidenceInsight>;
}

export async function runPlanService(
  records: YearRecord[],
  insights: EvidenceInsight[]
): Promise<FuturePlan> {
  const cacheKey = buildScopedCacheKey("plan", {
    privacy: computePrivacySnapshot(records),
    records,
    insights,
  });
  const cached = planCache.get(cacheKey);
  if (cached) return cached;

  return inflightRequests.run(cacheKey, async () => {
    const allowedIds = new Set(records.map((r) => r.id));
    const raw = await generateStructuredJson(buildPlanPrompt(records, insights));
    const rawGoals = requiredArray(raw.goals, "goals", "plan");

    const goals: FutureGoal[] = rawGoals.slice(0, 6).map((g, idx) => {
      const obj = g && typeof g === "object" ? (g as Record<string, unknown>) : {};
      const { valid } = validateEvidenceIds(obj.evidenceIds, allowedIds);
      return {
        id: `GOAL-${idx + 1}`,
        title: requiredText(obj.title, `goal ${idx + 1} title`, "plan"),
        rationale: requiredText(obj.rationale, `goal ${idx + 1} rationale`, "plan"),
        evidenceIds: valid,
        actionSteps: requiredArray(obj.actionSteps, `goal ${idx + 1} actionSteps`, "plan")
          .filter((x): x is string => typeof x === "string").slice(0, 5),
        milestones: requiredArray(obj.milestones, `goal ${idx + 1} milestones`, "plan")
          .filter((x): x is string => typeof x === "string").slice(0, 4),
        insufficientEvidence: Boolean(obj.insufficientEvidence) || valid.length === 0,
      };
    });

    const plan: FuturePlan = {
      theme: requiredText(raw.theme, "theme", "plan"),
      goals,
      insufficientEvidenceNotes: Array.isArray(raw.insufficientEvidenceNotes)
        ? raw.insufficientEvidenceNotes
            .filter((x): x is string => typeof x === "string")
            .slice(0, 6)
        : [],
      generatedAt: new Date().toISOString(),
    };
    planCache.set(cacheKey, plan);
    return plan;
  }) as Promise<FuturePlan>;
}

export async function runStoryService(
  records: YearRecord[],
  insights: EvidenceInsight[]
): Promise<YearStory> {
  // Defense-in-depth server-side privacy filtering.
  // Never forwards private records, derived private insights, or chat history.
  const {
    publicRecords,
    excludedPrivateRecords,
    safeInsights,
    excludedInsights,
  } = filterForPublicStory(records, insights);

  if (publicRecords.length === 0) {
    throw new AiHttpError(
      "No non-private records are available to generate a shareable Year Story.",
      400,
      "NO_PUBLIC_RECORDS",
      "Mark at least one record as public in the Privacy tab."
    );
  }

  const privacySnapshot = computePrivacySnapshot(records);
  const cacheKey = buildScopedCacheKey("story", {
    privacySnapshot,
    publicRecords,
    safeInsights,
  });
  const cached = storyCache.get(cacheKey);
  if (cached) return cached;

  return inflightRequests.run(cacheKey, async () => {
    const raw = await generateStructuredJson(
      buildStoryPrompt(publicRecords, safeInsights)
    );

    const story: YearStory = {
      title: requiredText(raw.title, "title", "story"),
      subtitle: requiredText(raw.subtitle, "subtitle", "story"),
      narrative: requiredText(raw.narrative, "narrative", "story"),
      highlights: requiredArray(raw.highlights, "highlights", "story")
        .filter((x): x is string => typeof x === "string").slice(0, 6),
      closingReflection: requiredText(raw.closingReflection, "closingReflection", "story"),
      includedRecordIds: publicRecords.map((r) => r.id),
      excludedPrivateCount: excludedPrivateRecords.length,
      excludedInsightCount: excludedInsights.length,
      generatedAt: new Date().toISOString(),
      privacySnapshot,
    };
    storyCache.set(cacheKey, story);
    return story;
  }) as Promise<YearStory>;
}
