import type { AnalysisResult, EvidenceInsight, MonthlyStat, YearRecord } from "../../types/index.ts";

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

export function normalizeDate(raw?: string): string {
  if (!raw) return "Unknown";
  const trimmed = raw.trim();
  const ics = trimmed.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ics) return `${ics[1]}-${ics[2]}-${ics[3]}`;
  const iso = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  return trimmed.slice(0, 24);
}

export function makeEvidenceId(nextIndex: number): string {
  return `EV-${String(nextIndex).padStart(3, "0")}`;
}

export function getNextIdStart(records: YearRecord[]): number {
  let max = 0;
  for (const r of records) {
    const m = r.id.match(/(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

export function clampScale(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1 || num > 5) return undefined;
  return Math.round(num);
}

export function flattenInsights(analysis: AnalysisResult | null): EvidenceInsight[] {
  if (!analysis) return [];
  return [
    ...analysis.patterns,
    ...analysis.achievements,
    ...analysis.challenges,
    ...analysis.turningPoints,
    ...analysis.blindSpots,
  ];
}

export function computeMonthlyStats(records: YearRecord[]): MonthlyStat[] {
  const map = new Map<
    string,
    { count: number; moodSum: number; moodCount: number; energySum: number; energyCount: number }
  >();

  for (const r of records) {
    if (r.month === "Unknown") continue;
    const bucket = map.get(r.month) ?? {
      count: 0,
      moodSum: 0,
      moodCount: 0,
      energySum: 0,
      energyCount: 0,
    };
    bucket.count += 1;
    if (typeof r.mood === "number") {
      bucket.moodSum += r.mood;
      bucket.moodCount += 1;
    }
    if (typeof r.energy === "number") {
      bucket.energySum += r.energy;
      bucket.energyCount += 1;
    }
    map.set(r.month, bucket);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, s]) => ({
      month,
      short: month.slice(5),
      count: s.count,
      avgMood: s.moodCount > 0 ? s.moodSum / s.moodCount : null,
      avgEnergy: s.energyCount > 0 ? s.energySum / s.energyCount : null,
    }));
}
