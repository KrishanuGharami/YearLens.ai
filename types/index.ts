export type RecordCategory =
  | "journal"
  | "calendar"
  | "work"
  | "health"
  | "habit"
  | "finance"
  | "social"
  | "other";

export type RecordSource = "csv" | "txt" | "json" | "ics" | "paste" | "demo";

export interface YearRecord {
  id: string;
  date: string;
  month: string;
  title: string;
  content: string;
  category: RecordCategory;
  source: RecordSource;
  sourceName: string;
  mood?: number;
  energy?: number;
  isPrivate: boolean;
}

export type InsightSection =
  | "patterns"
  | "achievements"
  | "challenges"
  | "turningPoints"
  | "blindSpots";

export interface EvidenceInsight {
  id: string;
  section: InsightSection;
  title: string;
  summary: string;
  evidenceIds: string[];
  invalidEvidenceIds?: string[];
  confidence: "high" | "medium" | "low" | "insufficient";
  insufficientEvidence: boolean;
  caveat?: string;
  revisedFrom?: string;
  userChallenge?: string;
}

export interface AnalysisResult {
  overview: string;
  insufficientDataAreas: string[];
  patterns: EvidenceInsight[];
  achievements: EvidenceInsight[];
  challenges: EvidenceInsight[];
  turningPoints: EvidenceInsight[];
  blindSpots: EvidenceInsight[];
  generatedAt: string;
  recordCountUsed: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  evidenceIds?: string[];
  invalidEvidenceIds?: string[];
  insufficientEvidence?: boolean;
  note?: string;
  timestamp: string;
}

export interface FutureGoal {
  id: string;
  title: string;
  rationale: string;
  evidenceIds: string[];
  actionSteps: string[];
  milestones: string[];
  insufficientEvidence: boolean;
}

export interface FuturePlan {
  theme: string;
  goals: FutureGoal[];
  insufficientEvidenceNotes: string[];
  generatedAt: string;
}

export interface YearStory {
  title: string;
  subtitle: string;
  narrative: string;
  highlights: string[];
  closingReflection: string;
  includedRecordIds: string[];
  excludedPrivateCount: number;
  excludedInsightCount: number;
  generatedAt: string;
  privacySnapshot: string;
}

export type AiAction = "analyze" | "chat" | "challenge" | "plan" | "story";

export type TabId =
  | "import"
  | "analyze"
  | "evidence"
  | "chat"
  | "challenge"
  | "plan"
  | "privacy"
  | "story";

export interface AiRequestPayload {
  action: AiAction;
  records: YearRecord[];
  question?: string;
  chatHistory?: Array<{ role: "user" | "assistant"; content: string }>;
  insight?: EvidenceInsight;
  challengeText?: string;
  insights?: EvidenceInsight[];
}

export interface AiErrorResponse {
  error: string;
  code?: string;
  hint?: string;
}

export interface MonthlyStat {
  month: string;
  short: string;
  count: number;
  avgMood: number | null;
  avgEnergy: number | null;
}
