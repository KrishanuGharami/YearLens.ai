import type { RecordCategory, RecordSource, YearRecord } from "./types.ts";
import { extractMonth } from "./validation.ts";

const CATEGORY_MAP: Record<string, RecordCategory> = {
  journal: "journal",
  note: "journal",
  notes: "journal",
  diary: "journal",
  calendar: "calendar",
  event: "calendar",
  meeting: "calendar",
  work: "work",
  career: "work",
  project: "work",
  health: "health",
  fitness: "health",
  sleep: "health",
  workout: "health",
  medical: "health",
  therapy: "health",
  habit: "habit",
  habits: "habit",
  finance: "finance",
  money: "finance",
  budget: "finance",
  social: "social",
  family: "social",
  friends: "social",
};

function normalizeCategory(raw?: string): RecordCategory {
  if (!raw) return "other";
  const key = raw.trim().toLowerCase();
  return CATEGORY_MAP[key] ?? "other";
}

function clampScale(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) return undefined;
  if (num < 1 || num > 5) return undefined;
  return Math.round(num);
}

function normalizeDate(raw?: string): string {
  if (!raw) return "Unknown";
  const trimmed = raw.trim();
  // ICS format YYYYMMDD or YYYYMMDDTHHMMSSZ
  const ics = trimmed.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ics) return `${ics[1]}-${ics[2]}-${ics[3]}`;
  const iso = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  return trimmed.slice(0, 24);
}

export function makeEvidenceId(nextIndex: number): string {
  return `EV-${String(nextIndex).padStart(3, "0")}`;
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsv(
  text: string,
  sourceName: string,
  startIndex: number
): YearRecord[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader = headers.some((h) =>
    ["date", "title", "content", "note", "notes", "summary", "text", "category", "mood", "energy"].includes(h)
  );

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const colIdx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const dateIdx = hasHeader ? colIdx(["date", "day", "timestamp", "created_at"]) : 0;
  const titleIdx = hasHeader ? colIdx(["title", "event", "summary", "name"]) : -1;
  const contentIdx = hasHeader
    ? colIdx(["content", "note", "notes", "description", "text", "entry", "body"])
    : 1;
  const categoryIdx = hasHeader ? colIdx(["category", "type", "tag"]) : -1;
  const moodIdx = hasHeader ? colIdx(["mood"]) : -1;
  const energyIdx = hasHeader ? colIdx(["energy"]) : -1;
  const privateIdx = hasHeader ? colIdx(["private", "isprivate", "is_private"]) : -1;

  const records: YearRecord[] = [];
  for (const line of dataLines) {
    const cols = parseCsvLine(line);
    const rawDate = dateIdx >= 0 ? cols[dateIdx] : "";
    const content = (contentIdx >= 0 ? cols[contentIdx] : "") || cols.join(" | ");
    if (!content.trim()) continue;
    const title = (titleIdx >= 0 ? cols[titleIdx] : "") || content.slice(0, 56);
    const date = normalizeDate(rawDate);
    const isPrivateRaw = privateIdx >= 0 ? cols[privateIdx]?.toLowerCase() : "";
    const isPrivate = isPrivateRaw === "true" || isPrivateRaw === "1" || isPrivateRaw === "yes";

    records.push({
      id: makeEvidenceId(startIndex + records.length),
      date,
      month: extractMonth(date),
      title: title.slice(0, 120),
      content: content.slice(0, 2000),
      category: normalizeCategory(categoryIdx >= 0 ? cols[categoryIdx] : undefined),
      source: "csv",
      sourceName,
      mood: moodIdx >= 0 ? clampScale(cols[moodIdx]) : undefined,
      energy: energyIdx >= 0 ? clampScale(cols[energyIdx]) : undefined,
      isPrivate,
    });
  }
  return records;
}

export function parseJson(
  text: string,
  sourceName: string,
  startIndex: number
): YearRecord[] {
  const parsed = JSON.parse(text) as unknown;
  const arr = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && "records" in parsed && Array.isArray((parsed as { records: unknown }).records)
      ? (parsed as { records: unknown[] }).records
      : [parsed];

  const records: YearRecord[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const content = String(
      obj.content ?? obj.note ?? obj.notes ?? obj.description ?? obj.text ?? obj.summary ?? ""
    ).trim();
    const title = String(obj.title ?? obj.event ?? obj.name ?? content.slice(0, 56)).trim();
    if (!content && !title) continue;
    const date = normalizeDate(
      typeof obj.date === "string"
        ? obj.date
        : typeof obj.timestamp === "string"
          ? obj.timestamp
          : undefined
    );
    records.push({
      id: makeEvidenceId(startIndex + records.length),
      date,
      month: extractMonth(date),
      title: (title || "Entry").slice(0, 120),
      content: (content || title).slice(0, 2000),
      category: normalizeCategory(typeof obj.category === "string" ? obj.category : undefined),
      source: "json",
      sourceName,
      mood: clampScale(obj.mood),
      energy: clampScale(obj.energy),
      isPrivate: Boolean(obj.isPrivate ?? obj.private ?? obj.is_private),
    });
  }
  return records;
}

export function parseIcs(
  text: string,
  sourceName: string,
  startIndex: number
): YearRecord[] {
  // Unfold RFC 5545 folded lines
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const records: YearRecord[] = [];

  for (const block of blocks) {
    const endIdx = block.search(/END:VEVENT/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const getField = (name: string) => {
      const match = body.match(new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, "im"));
      return match ? match[1].replace(/\\n/g, " ").replace(/\\,/g, ",").trim() : "";
    };

    const summary = getField("SUMMARY");
    const description = getField("DESCRIPTION");
    const location = getField("LOCATION");
    const dtStart = getField("DTSTART");
    const categories = getField("CATEGORIES");
    const privacyClass = getField("CLASS").toUpperCase();

    if (!summary && !description) continue;
    const date = normalizeDate(dtStart);
    const combined = [description, location ? `Location: ${location}` : ""]
      .filter(Boolean)
      .join(" | ");

    records.push({
      id: makeEvidenceId(startIndex + records.length),
      date,
      month: extractMonth(date),
      title: (summary || "Calendar event").slice(0, 120),
      content: (combined || summary).slice(0, 2000),
      category: normalizeCategory(categories || "calendar"),
      source: "ics",
      sourceName,
      isPrivate: privacyClass === "PRIVATE" || privacyClass === "CONFIDENTIAL",
    });
  }
  return records;
}

export function parseTxt(
  text: string,
  sourceName: string,
  startIndex: number,
  source: RecordSource = "txt",
  defaults?: { date?: string; category?: RecordCategory; isPrivate?: boolean }
): YearRecord[] {
  const chunks = text
    .split(/\r?\n\s*\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  if (chunks.length === 0) return [];
  const records: YearRecord[] = [];

  for (const chunk of chunks) {
    // Detect optional leading YYYY-MM-DD
    const dateMatch = chunk.match(/^(\d{4}-\d{2}-\d{2})[:\s-]+([\s\S]+)$/);
    const date = dateMatch
      ? normalizeDate(dateMatch[1])
      : normalizeDate(defaults?.date || "");
    const content = dateMatch ? dateMatch[2].trim() : chunk;
    const firstLine = content.split(/\r?\n/)[0].trim();

    records.push({
      id: makeEvidenceId(startIndex + records.length),
      date,
      month: extractMonth(date),
      title: firstLine.slice(0, 64) || "Journal note",
      content: content.slice(0, 2000),
      category: defaults?.category ?? "journal",
      source,
      sourceName,
      isPrivate: Boolean(defaults?.isPrivate),
    });
  }
  return records;
}

export function parseUploadedFile(
  fileName: string,
  content: string,
  startIndex: number
): YearRecord[] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) return parseCsv(content, fileName, startIndex);
  if (lower.endsWith(".json")) return parseJson(content, fileName, startIndex);
  if (lower.endsWith(".ics")) return parseIcs(content, fileName, startIndex);
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return parseTxt(content, fileName, startIndex, "txt");
  }
  throw new Error(`Unsupported file format for "${fileName}". Upload CSV, TXT, JSON, or ICS.`);
}
