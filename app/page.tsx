"use client";

import React, { useMemo, useRef, useState } from "react";
import { DEMO_RECORDS } from "@/lib/demo-data";
import { parseTxt, parseUploadedFile } from "@/lib/parsers";
import type {
  AiAction,
  AiErrorResponse,
  AnalysisResult,
  ChatMessage,
  EvidenceInsight,
  FuturePlan,
  InsightSection,
  RecordCategory,
  YearRecord,
  YearStory,
} from "@/lib/types";
import { computePrivacySnapshot, filterForPublicStory } from "@/lib/validation";

type TabId =
  | "import"
  | "analyze"
  | "evidence"
  | "chat"
  | "challenge"
  | "plan"
  | "privacy"
  | "story";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "import", label: "Import" },
  { id: "analyze", label: "Analyze" },
  { id: "evidence", label: "Evidence" },
  { id: "chat", label: "AI Chat" },
  { id: "challenge", label: "Challenge" },
  { id: "plan", label: "Future Plan" },
  { id: "privacy", label: "Privacy" },
  { id: "story", label: "Year Story" },
];

const SECTION_META: Array<{ key: InsightSection; label: string; desc: string }> = [
  { key: "patterns", label: "Patterns", desc: "Recurring habits, energy cycles, and behaviors." },
  { key: "achievements", label: "Achievements", desc: "Verified wins and concrete progress." },
  { key: "challenges", label: "Challenges", desc: "Draining periods, bottlenecks, and setbacks." },
  { key: "turningPoints", label: "Turning Points", desc: "Moments where trajectory shifted." },
  { key: "blindSpots", label: "Blind Spots", desc: "Gaps, assumptions, or unlogged signals." },
];

const SUGGESTED_QUESTIONS = [
  "Which months drained me most, and why?",
  "What habits preceded my best mood and energy weeks?",
  "Where do my records show blind spots or missing evidence?",
];

const CATEGORIES: RecordCategory[] = [
  "journal",
  "calendar",
  "work",
  "health",
  "habit",
  "finance",
  "social",
  "other",
];

function nextIdStart(records: YearRecord[]): number {
  let max = 0;
  for (const r of records) {
    const m = r.id.match(/(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

function flattenInsights(analysis: AnalysisResult | null): EvidenceInsight[] {
  if (!analysis) return [];
  return [
    ...analysis.patterns,
    ...analysis.achievements,
    ...analysis.challenges,
    ...analysis.turningPoints,
    ...analysis.blindSpots,
  ];
}

export default function YearLensPage() {
  const [activeTab, setActiveTab] = useState<TabId>("import");
  const [records, setRecords] = useState<YearRecord[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [futurePlan, setFuturePlan] = useState<FuturePlan | null>(null);
  const [story, setStory] = useState<YearStory | null>(null);
  const [storyInvalidated, setStoryInvalidated] = useState(false);

  const [loadingAction, setLoadingAction] = useState<AiAction | null>(null);
  const [errorState, setErrorState] = useState<AiErrorResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Import state
  const [pasteText, setPasteText] = useState("");
  const [pasteDate, setPasteDate] = useState("2026-12-19");
  const [pasteCategory, setPasteCategory] = useState<RecordCategory>("journal");
  const [pastePrivate, setPastePrivate] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Evidence state
  const [evidenceSearch, setEvidenceSearch] = useState("");
  const [evidenceFilter, setEvidenceFilter] = useState<"all" | "public" | "private">("all");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Challenge state
  const [selectedInsightId, setSelectedInsightId] = useState<string>("");
  const [customClaim, setCustomClaim] = useState("");
  const [challengeText, setChallengeText] = useState("");
  const [challengeResult, setChallengeResult] = useState<{
    original: EvidenceInsight;
    revised: EvidenceInsight;
  } | null>(null);

  const allInsights = useMemo(() => flattenInsights(analysis), [analysis]);
  const privacyAudit = useMemo(
    () => filterForPublicStory(records, allInsights),
    [records, allInsights]
  );
  const currentPrivacySnapshot = useMemo(
    () => computePrivacySnapshot(records),
    [records]
  );

  const publicCount = privacyAudit.publicRecords.length;
  const privateCount = privacyAudit.excludedPrivateRecords.length;

  const monthlyStats = useMemo(() => {
    const map = new Map<string, { count: number; moodSum: number; moodCount: number; energySum: number; energyCount: number }>();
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
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = evidenceSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (evidenceFilter === "public" && r.isPrivate) return false;
      if (evidenceFilter === "private" && !r.isPrivate) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.content.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.month.toLowerCase().includes(q)
      );
    });
  }, [records, evidenceSearch, evidenceFilter]);

  function clearFeedback() {
    setErrorState(null);
    setNotice(null);
  }

  function jumpToEvidence(id: string) {
    setEvidenceFilter("all");
    setEvidenceSearch("");
    setHighlightedId(id);
    setActiveTab("evidence");
  }

  function loadDemoData() {
    clearFeedback();
    setRecords(DEMO_RECORDS);
    setAnalysis(null);
    setChatMessages([]);
    setFuturePlan(null);
    setStory(null);
    setStoryInvalidated(false);
    setChallengeResult(null);
    setNotice(
      `Loaded ${DEMO_RECORDS.length} demo records across 12 months (including 2 private records: EV-006 & EV-014). Ready to analyze!`
    );
    setActiveTab("analyze");
  }

  function clearAllData() {
    clearFeedback();
    setRecords([]);
    setAnalysis(null);
    setChatMessages([]);
    setFuturePlan(null);
    setStory(null);
    setStoryInvalidated(false);
    setChallengeResult(null);
    setNotice("Workspace cleared.");
  }

  async function handleFileUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    clearFeedback();
    try {
      let running = [...records];
      let added = 0;
      for (const file of Array.from(files)) {
        const text = await file.text();
        const parsed = parseUploadedFile(file.name, text, nextIdStart(running));
        running = [...running, ...parsed];
        added += parsed.length;
      }
      setRecords(running);
      if (story) {
        setStory(null);
        setStoryInvalidated(true);
      }
      setNotice(`Imported ${added} record(s) from ${files.length} file(s).`);
    } catch (err) {
      setErrorState({
        error: err instanceof Error ? err.message : "Failed to parse uploaded file.",
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handlePasteAdd(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();
    if (!pasteText.trim()) {
      setErrorState({ error: "Paste at least one journal note before adding." });
      return;
    }
    const added = parseTxt(pasteText, "pasted_note.txt", nextIdStart(records), "paste", {
      date: pasteDate,
      category: pasteCategory,
      isPrivate: pastePrivate,
    });
    setRecords((prev) => [...prev, ...added]);
    setPasteText("");
    if (story && added.some((r) => r.isPrivate)) {
      setStory(null);
      setStoryInvalidated(true);
    }
    setNotice(`Added ${added.length} record(s) with unique evidence IDs.`);
  }

  function toggleRecordPrivacy(id: string) {
    setRecords((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isPrivate: !r.isPrivate } : r))
    );
    if (story) {
      setStory(null);
      setStoryInvalidated(true);
      setNotice("Privacy settings changed — previous Year Story was invalidated.");
    }
  }

  function setAllPrivacy(isPrivate: boolean) {
    setRecords((prev) => prev.map((r) => ({ ...r, isPrivate })));
    if (story) {
      setStory(null);
      setStoryInvalidated(true);
      setNotice("Bulk privacy update applied — previous Year Story was invalidated.");
    }
  }

  async function callAi<T>(payload: Record<string, unknown>, action: AiAction): Promise<T | null> {
    clearFeedback();
    setLoadingAction(action);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorState({
          error: data.error || `Request failed (${res.status}).`,
          code: data.code,
          hint: data.hint,
        });
        return null;
      }
      return data as T;
    } catch (err) {
      setErrorState({
        error: err instanceof Error ? err.message : "Network error calling /api/ai.",
      });
      return null;
    } finally {
      setLoadingAction(null);
    }
  }

  async function runAnalyze() {
    const data = await callAi<{ analysis: AnalysisResult }>({ records }, "analyze");
    if (data?.analysis) {
      setAnalysis(data.analysis);
      const firstInsight = flattenInsights(data.analysis)[0];
      if (firstInsight && !selectedInsightId) setSelectedInsightId(firstInsight.id);
      setNotice(`Analysis complete across ${data.analysis.recordCountUsed} records.`);
    }
  }

  async function sendChat(questionText?: string) {
    const q = (questionText ?? chatInput).trim();
    if (!q) return;
    const userMsg: ChatMessage = {
      id: `MSG-${Date.now()}-U`,
      role: "user",
      content: q,
      timestamp: new Date().toLocaleTimeString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");

    const data = await callAi<{
      reply: {
        answer: string;
        evidenceIds: string[];
        invalidEvidenceIds?: string[];
        insufficientEvidence: boolean;
        note?: string;
      };
    }>(
      {
        records,
        question: q,
        chatHistory: chatMessages.slice(-6).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      },
      "chat"
    );

    if (data?.reply) {
      const botMsg: ChatMessage = {
        id: `MSG-${Date.now()}-A`,
        role: "assistant",
        content: data.reply.answer,
        evidenceIds: data.reply.evidenceIds,
        invalidEvidenceIds: data.reply.invalidEvidenceIds,
        insufficientEvidence: data.reply.insufficientEvidence,
        note: data.reply.note,
        timestamp: new Date().toLocaleTimeString(),
      };
      setChatMessages((prev) => [...prev, botMsg]);
    }
  }

  async function runChallenge(e: React.FormEvent) {
    e.preventDefault();
    const chosen = allInsights.find((i) => i.id === selectedInsightId);
    const targetInsight: EvidenceInsight | null = chosen
      ? chosen
      : customClaim.trim()
        ? {
            id: "CUSTOM-1",
            section: "patterns",
            title: "User-submitted conclusion",
            summary: customClaim.trim(),
            evidenceIds: [],
            confidence: "low",
            insufficientEvidence: true,
          }
        : null;

    if (!targetInsight || !challengeText.trim()) {
      setErrorState({
        error: "Pick an existing insight (or enter a claim) and write your challenge.",
      });
      return;
    }

    const data = await callAi<{ revisedInsight: EvidenceInsight }>(
      { records, insight: targetInsight, challengeText },
      "challenge"
    );

    if (data?.revisedInsight) {
      setChallengeResult({ original: targetInsight, revised: data.revisedInsight });
      if (chosen && analysis) {
        const sec = chosen.section;
        setAnalysis({
          ...analysis,
          [sec]: analysis[sec].map((item) =>
            item.id === chosen.id ? data.revisedInsight : item
          ),
        });
      }
      setNotice("Revised insight generated and grounded against your source records.");
    }
  }

  async function runFuturePlan() {
    const data = await callAi<{ plan: FuturePlan }>(
      { records, insights: allInsights },
      "plan"
    );
    if (data?.plan) {
      setFuturePlan(data.plan);
      setNotice("Future Plan generated with measurable milestones.");
    }
  }

  async function runYearStory() {
    // Client-side privacy filtering before request (AND enforced again server-side).
    // Never include unfiltered chatHistory or private-derived insights.
    const { publicRecords, safeInsights } = filterForPublicStory(records, allInsights);
    const data = await callAi<{ story: YearStory }>(
      {
        records: publicRecords,
        insights: safeInsights,
      },
      "story"
    );
    if (data?.story) {
      setStory({
        ...data.story,
        excludedPrivateCount: privacyAudit.excludedPrivateRecords.length,
        excludedInsightCount: privacyAudit.excludedInsights.length,
        privacySnapshot: currentPrivacySnapshot,
      });
      setStoryInvalidated(false);
      setNotice("Shareable Year Story generated using only public records.");
    }
  }

  function storyAsText(s: YearStory): string {
    return [
      `# ${s.title}`,
      s.subtitle,
      "",
      s.narrative,
      "",
      "## Key Highlights",
      ...s.highlights.map((h) => `- ${h}`),
      "",
      s.closingReflection,
      "",
      `---`,
      `Generated with YearLens AI using ${s.includedRecordIds.length} public record(s). (${s.excludedPrivateCount} private record(s) excluded.)`,
    ].join("\n");
  }

  async function copyStory() {
    if (!story) return;
    await navigator.clipboard.writeText(storyAsText(story));
    setNotice("Year Story copied to clipboard.");
  }

  function downloadStory() {
    if (!story) return;
    const blob = new Blob([storyAsText(story)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "yearlens-story.md";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Downloaded yearlens-story.md.");
  }

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (idx + delta + TABS.length) % TABS.length;
    const nextTab = TABS[nextIdx];
    setActiveTab(nextTab.id);
    document.getElementById(`tab-${nextTab.id}`)?.focus();
  }

  function renderEvidencePills(ids: string[], invalidIds?: string[]) {
    return (
      <div className="row" style={{ marginTop: 8 }}>
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            className="pill pill-ev"
            onClick={() => jumpToEvidence(id)}
            title={`Inspect source record ${id}`}
          >
            {id}
          </button>
        ))}
        {invalidIds && invalidIds.length > 0 && (
          <span className="pill pill-warn" title="Stripped unverified IDs returned by AI">
            Removed unverified: {invalidIds.join(", ")}
          </span>
        )}
      </div>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>
            <span className="brand-dot" aria-hidden="true" />
            YearLens AI
          </h1>
          <p>Your Year, Understood — evidence-grounded review with privacy-first storytelling.</p>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={loadDemoData}
          >
            Try Demo
          </button>
          {records.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={clearAllData}
            >
              Clear Data
            </button>
          )}
        </div>
      </header>

      <section className="stats-strip" aria-label="Workspace summary">
        <div className="stat-card">
          <div className="stat-label">Records</div>
          <div className="stat-value">{records.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Public (Story-safe)</div>
          <div className="stat-value emerald">{publicCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Private (Excluded)</div>
          <div className="stat-value amber">{privateCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Insights Generated</div>
          <div className="stat-value">{allInsights.length}</div>
        </div>
      </section>

      <nav className="tablist" role="tablist" aria-label="YearLens AI workflow tabs">
        {TABS.map((tab, idx) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            id={`tab-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            className="tab-btn"
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, idx)}
          >
            {tab.label}
            {tab.id === "privacy" && privateCount > 0 ? ` (${privateCount})` : ""}
          </button>
        ))}
      </nav>

      {errorState && (
        <div className="banner banner-error" role="alert">
          <strong>Error:</strong> {errorState.error}
          {errorState.hint && <div style={{ marginTop: 4 }}>{errorState.hint}</div>}
        </div>
      )}

      {notice && !errorState && (
        <div className="banner banner-ok" role="status">
          {notice}
        </div>
      )}

      {/* IMPORT TAB */}
      {activeTab === "import" && (
        <section id="panel-import" role="tabpanel" aria-labelledby="tab-import" className="stack">
          <div className="grid-2">
            <div className="card stack">
              <div>
                <h2>Upload Files</h2>
                <p className="muted">
                  Import <strong>CSV, TXT, JSON, or ICS</strong> exports. Each record receives a
                  unique evidence ID (<code>EV-001</code>, <code>EV-002</code>, …).
                </p>
              </div>
              <div
                className="dropzone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileUpload(e.dataTransfer.files);
                }}
              >
                <label htmlFor="file-upload" className="muted" style={{ display: "block", marginBottom: 10 }}>
                  Drag &amp; drop or choose CSV, TXT, JSON, or ICS files
                </label>
                <input
                  ref={fileInputRef}
                  id="file-upload"
                  type="file"
                  accept=".csv,.txt,.md,.json,.ics"
                  multiple
                  onChange={(e) => handleFileUpload(e.target.files)}
                  className="input"
                />
              </div>
              <div className="row">
                <button type="button" className="btn btn-primary" onClick={loadDemoData}>
                  Try Demo (20 Realistic Records)
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={records.length === 0}
                  onClick={() => setActiveTab("analyze")}
                >
                  Go to Analyze →
                </button>
              </div>
            </div>

            <form className="card stack" onSubmit={handlePasteAdd}>
              <div>
                <h2>Paste Journal Notes</h2>
                <p className="muted">
                  Separate multiple entries with a blank line. Prefix with <code>YYYY-MM-DD:</code> to auto-assign dates.
                </p>
              </div>
              <div className="field">
                <label htmlFor="paste-notes">Journal or Reflection Text</label>
                <textarea
                  id="paste-notes"
                  className="textarea"
                  placeholder="2026-08-14: Finished a tough sprint and felt relieved after taking Friday afternoon off."
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="paste-date">Default Date</label>
                  <input
                    id="paste-date"
                    type="date"
                    className="input"
                    value={pasteDate}
                    onChange={(e) => setPasteDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="paste-cat">Category</label>
                  <select
                    id="paste-cat"
                    className="select"
                    value={pasteCategory}
                    onChange={(e) => setPasteCategory(e.target.value as RecordCategory)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="row" style={{ fontSize: "0.86rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={pastePrivate}
                  onChange={(e) => setPastePrivate(e.target.checked)}
                />
                Mark pasted record(s) as Private (excluded from Year Story)
              </label>
              <button type="submit" className="btn btn-primary">
                Add Record(s)
              </button>
            </form>
          </div>

          <div className="card">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <h3>Loaded Preview ({records.length} records)</h3>
              {records.length > 0 && (
                <button type="button" className="btn btn-sm" onClick={() => setActiveTab("evidence")}>
                  Inspect All Evidence
                </button>
              )}
            </div>
            {records.length === 0 ? (
              <p className="muted">No records imported yet. Upload files, paste notes, or click Try Demo.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Date</th>
                      <th>Category</th>
                      <th>Title</th>
                      <th>Privacy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.slice(0, 10).map((r) => (
                      <tr key={r.id}>
                        <td>
                          <button type="button" className="pill pill-ev" onClick={() => jumpToEvidence(r.id)}>
                            {r.id}
                          </button>
                        </td>
                        <td>{r.date}</td>
                        <td>{r.category}</td>
                        <td>{r.title}</td>
                        <td>
                          <span className={`pill ${r.isPrivate ? "pill-private" : ""}`}>
                            {r.isPrivate ? "Private" : "Public"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {records.length > 10 && (
                  <p className="muted" style={{ marginTop: 8 }}>
                    Showing first 10 of {records.length} records. View all in Evidence tab.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ANALYZE TAB */}
      {activeTab === "analyze" && (
        <section id="panel-analyze" role="tabpanel" aria-labelledby="tab-analyze" className="stack">
          <div className="card row-between">
            <div>
              <h2>Year-in-Review Analysis</h2>
              <p className="muted">
                Powered by server-side Gemini API. Every insight is checked against actual record IDs.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={records.length === 0 || loadingAction !== null}
              onClick={runAnalyze}
            >
              {loadingAction === "analyze" ? (
                <>
                  <span className="spinner" /> Analyzing…
                </>
              ) : analysis ? (
                "Re-Run Analysis"
              ) : (
                "Analyze My Year"
              )}
            </button>
          </div>

          {monthlyStats.length > 0 && (
            <div className="card">
              <div className="row-between">
                <h3>Monthly Mood Signal (Record-Derived)</h3>
                <span className="muted" style={{ fontSize: "0.78rem" }}>
                  Computed directly from numeric mood fields (1–5)
                </span>
              </div>
              <div className="chart-bars">
                {monthlyStats.map((m) => {
                  const score = m.avgMood ?? 0;
                  const height = m.avgMood !== null ? Math.max(12, Math.round((score / 5) * 100)) : 8;
                  const isLow = m.avgMood !== null && m.avgMood <= 2.3;
                  return (
                    <div key={m.month} className="bar-col" title={`${m.month}: ${m.count} record(s), avg mood ${m.avgMood ? m.avgMood.toFixed(1) : "n/a"}`}>
                      <div className="bar-track">
                        <div className={`bar-fill ${isLow ? "low" : ""}`} style={{ height: `${height}%` }} />
                      </div>
                      <span className="bar-label">{m.short}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!analysis ? (
            <div className="card">
              <p className="muted">
                {records.length === 0
                  ? "Import data or click Try Demo first to run your analysis."
                  : "Click 'Analyze My Year' to identify patterns, achievements, challenges, turning points, and blind spots."}
              </p>
            </div>
          ) : (
            <>
              <div className="card stack">
                <div className="row-between">
                  <h3>Executive Summary</h3>
                  <span className="pill">Records analyzed: {analysis.recordCountUsed}</span>
                </div>
                <p style={{ margin: 0 }}>{analysis.overview}</p>
                {analysis.insufficientDataAreas.length > 0 && (
                  <div className="banner banner-warn" style={{ marginBottom: 0 }}>
                    <strong>Insufficient evidence noted:</strong>{" "}
                    {analysis.insufficientDataAreas.join(" · ")}
                  </div>
                )}
              </div>

              <div className="grid-2">
                {SECTION_META.map((sec) => {
                  const items = analysis[sec.key];
                  return (
                    <div key={sec.key} className="card stack">
                      <div>
                        <h3>{sec.label}</h3>
                        <p className="muted" style={{ margin: 0, fontSize: "0.82rem" }}>
                          {sec.desc}
                        </p>
                      </div>
                      {items.length === 0 ? (
                        <p className="muted">Insufficient evidence for this section.</p>
                      ) : (
                        items.map((item) => (
                          <article key={item.id} className="record-item">
                            <div className="row-between">
                              <strong style={{ fontSize: "0.94rem" }}>{item.title}</strong>
                              <span
                                className={`pill ${
                                  item.insufficientEvidence ? "pill-warn" : ""
                                }`}
                              >
                                {item.confidence}
                              </span>
                            </div>
                            <p style={{ margin: "6px 0 4px", fontSize: "0.87rem", color: "#d5e4e0" }}>
                              {item.summary}
                            </p>
                            {item.caveat && (
                              <p className="muted" style={{ margin: "4px 0", fontSize: "0.8rem" }}>
                                Caveat: {item.caveat}
                              </p>
                            )}
                            {item.userChallenge && (
                              <p style={{ margin: "4px 0", fontSize: "0.78rem", color: "#6ee7b7" }}>
                                Revised after your challenge.
                              </p>
                            )}
                            {renderEvidencePills(item.evidenceIds, item.invalidEvidenceIds)}
                            <div style={{ marginTop: 8 }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  setSelectedInsightId(item.id);
                                  setActiveTab("challenge");
                                }}
                              >
                                Challenge this conclusion
                              </button>
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* EVIDENCE TAB */}
      {activeTab === "evidence" && (
        <section id="panel-evidence" role="tabpanel" aria-labelledby="tab-evidence" className="stack">
          <div className="card row-between">
            <div>
              <h2>Original Source Evidence</h2>
              <p className="muted">Inspect exact uploaded records referenced by AI insights.</p>
            </div>
            <div className="row">
              <input
                type="search"
                aria-label="Search evidence records"
                className="input"
                style={{ width: 220 }}
                placeholder="Search ID, month, text…"
                value={evidenceSearch}
                onChange={(e) => setEvidenceSearch(e.target.value)}
              />
              <select
                aria-label="Filter by privacy"
                className="select"
                style={{ width: 130 }}
                value={evidenceFilter}
                onChange={(e) => setEvidenceFilter(e.target.value as "all" | "public" | "private")}
              >
                <option value="all">All</option>
                <option value="public">Public only</option>
                <option value="private">Private only</option>
              </select>
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="card">
              <p className="muted">No matching records found.</p>
            </div>
          ) : (
            <div className="stack">
              {filteredRecords.map((r) => (
                <article
                  key={r.id}
                  className={`record-item ${highlightedId === r.id ? "highlighted" : ""}`}
                >
                  <div className="row-between">
                    <div className="row">
                      <span className="pill pill-ev">{r.id}</span>
                      <strong>{r.title}</strong>
                    </div>
                    <div className="row">
                      <span className="pill">{r.date}</span>
                      <span className="pill">{r.category}</span>
                      {typeof r.mood === "number" && <span className="pill">Mood {r.mood}/5</span>}
                      {typeof r.energy === "number" && <span className="pill">Energy {r.energy}/5</span>}
                      <button
                        type="button"
                        className={`btn btn-sm ${r.isPrivate ? "btn-danger" : ""}`}
                        onClick={() => toggleRecordPrivacy(r.id)}
                      >
                        {r.isPrivate ? "Private" : "Mark Private"}
                      </button>
                    </div>
                  </div>
                  <p style={{ margin: "8px 0 6px", fontSize: "0.91rem" }}>{r.content}</p>
                  <div className="muted" style={{ fontSize: "0.78rem" }}>
                    Source: {r.sourceName} ({r.source.toUpperCase()})
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* AI CHAT TAB */}
      {activeTab === "chat" && (
        <section id="panel-chat" role="tabpanel" aria-labelledby="tab-chat" className="card stack">
          <div>
            <h2>Ask YearLens AI</h2>
            <p className="muted">
              Ask evidence-backed questions about your year. Chat history is never included in Year Story generation.
            </p>
          </div>
          <div className="row">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="btn btn-sm"
                disabled={records.length === 0 || loadingAction !== null}
                onClick={() => sendChat(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <div className="chat-box" aria-live="polite">
            {chatMessages.length === 0 ? (
              <p className="muted">
                No questions yet. Try asking &ldquo;Which months drained me most, and why?&rdquo;
              </p>
            ) : (
              chatMessages.map((m) => (
                <div key={m.id} className={`chat-msg ${m.role}`}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", marginBottom: 4 }}>
                    {m.role === "user" ? "You" : "YearLens AI"} · {m.timestamp}
                  </div>
                  <div style={{ whiteSpace: "pre-wrap", fontSize: "0.92rem" }}>{m.content}</div>
                  {m.note && (
                    <div className="muted" style={{ fontSize: "0.8rem", marginTop: 6 }}>
                      Note: {m.note}
                    </div>
                  )}
                  {m.insufficientEvidence && (
                    <span className="pill pill-warn" style={{ marginTop: 6 }}>
                      Insufficient evidence
                    </span>
                  )}
                  {m.evidenceIds && m.evidenceIds.length > 0 && renderEvidencePills(m.evidenceIds, m.invalidEvidenceIds)}
                </div>
              ))
            )}
          </div>

          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              sendChat();
            }}
          >
            <input
              type="text"
              aria-label="Ask a question about your uploaded data"
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              placeholder="Which months drained me most, and why?"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={records.length === 0 || !chatInput.trim() || loadingAction !== null}
            >
              {loadingAction === "chat" ? (
                <>
                  <span className="spinner" /> Thinking…
                </>
              ) : (
                "Ask"
              )}
            </button>
          </form>
        </section>
      )}

      {/* CHALLENGE TAB */}
      {activeTab === "challenge" && (
        <section id="panel-challenge" role="tabpanel" aria-labelledby="tab-challenge" className="stack">
          <form className="card stack" onSubmit={runChallenge}>
            <div>
              <h2>Challenge or Correct a Conclusion</h2>
              <p className="muted">
                Provide missing context or dispute an AI finding. Gemini re-evaluates honestly against your actual records.
              </p>
            </div>
            <div className="field">
              <label htmlFor="insight-select">Select Insight to Challenge</label>
              <select
                id="insight-select"
                className="select"
                value={selectedInsightId}
                onChange={(e) => setSelectedInsightId(e.target.value)}
              >
                <option value="">-- Enter custom claim below --</option>
                {allInsights.map((i) => (
                  <option key={i.id} value={i.id}>
                    [{i.section}] {i.title}
                  </option>
                ))}
              </select>
            </div>
            {!selectedInsightId && (
              <div className="field">
                <label htmlFor="custom-claim">Custom Claim to Re-evaluate</label>
                <input
                  id="custom-claim"
                  className="input"
                  placeholder="e.g., March was only stressful because of poor sleep habits."
                  value={customClaim}
                  onChange={(e) => setCustomClaim(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="challenge-text">Your Correction / Challenge</label>
              <textarea
                id="challenge-text"
                className="textarea"
                placeholder="Explain what the analysis missed, e.g., 'In October the crunch was driven by unplanned executive scope rather than poor time management.'"
                value={challengeText}
                onChange={(e) => setChallengeText(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={records.length === 0 || loadingAction !== null}
            >
              {loadingAction === "challenge" ? (
                <>
                  <span className="spinner" /> Re-evaluating…
                </>
              ) : (
                "Generate Revised Insight"
              )}
            </button>
          </form>

          {challengeResult && (
            <div className="grid-2">
              <div className="card stack">
                <h3>Original Conclusion</h3>
                <strong>{challengeResult.original.title}</strong>
                <p className="muted" style={{ margin: 0 }}>{challengeResult.original.summary}</p>
                {renderEvidencePills(challengeResult.original.evidenceIds)}
              </div>
              <div className="card stack" style={{ borderColor: "var(--emerald-border)" }}>
                <div className="row-between">
                  <h3>Revised Insight</h3>
                  <span className="pill">{challengeResult.revised.confidence}</span>
                </div>
                <strong>{challengeResult.revised.title}</strong>
                <p style={{ margin: 0 }}>{challengeResult.revised.summary}</p>
                {challengeResult.revised.caveat && (
                  <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                    Caveat: {challengeResult.revised.caveat}
                  </p>
                )}
                {renderEvidencePills(
                  challengeResult.revised.evidenceIds,
                  challengeResult.revised.invalidEvidenceIds
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* FUTURE PLAN TAB */}
      {activeTab === "plan" && (
        <section id="panel-plan" role="tabpanel" aria-labelledby="tab-plan" className="stack">
          <div className="card row-between">
            <div>
              <h2>Future Plan</h2>
              <p className="muted">
                Generate realistic goals, weekly action steps, and measurable milestones tied to your evidence.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={records.length === 0 || loadingAction !== null}
              onClick={runFuturePlan}
            >
              {loadingAction === "plan" ? (
                <>
                  <span className="spinner" /> Planning…
                </>
              ) : futurePlan ? (
                "Regenerate Plan"
              ) : (
                "Generate Future Plan"
              )}
            </button>
          </div>

          {!futurePlan ? (
            <div className="card">
              <p className="muted">Click &ldquo;Generate Future Plan&rdquo; to create your evidence-grounded roadmap.</p>
            </div>
          ) : (
            <div className="stack">
              <div className="banner banner-ok" style={{ marginBottom: 0 }}>
                <strong>Guiding Theme:</strong> {futurePlan.theme}
              </div>
              {futurePlan.insufficientEvidenceNotes.length > 0 && (
                <div className="banner banner-warn" style={{ marginBottom: 0 }}>
                  <strong>Tracking gaps to close:</strong>{" "}
                  {futurePlan.insufficientEvidenceNotes.join(" · ")}
                </div>
              )}
              <div className="grid-2">
                {futurePlan.goals.map((g) => (
                  <article key={g.id} className="card stack">
                    <div className="row-between">
                      <h3>{g.title}</h3>
                      {g.insufficientEvidence && <span className="pill pill-warn">Low evidence</span>}
                    </div>
                    <p className="muted" style={{ margin: 0 }}>{g.rationale}</p>
                    <div>
                      <strong style={{ fontSize: "0.82rem", color: "var(--emerald-bright)" }}>Action Steps</strong>
                      <ul style={{ margin: "4px 0 0 18px", padding: 0, fontSize: "0.88rem" }}>
                        {g.actionSteps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <strong style={{ fontSize: "0.82rem", color: "var(--emerald-bright)" }}>Measurable Milestones</strong>
                      <ul style={{ margin: "4px 0 0 18px", padding: 0, fontSize: "0.88rem" }}>
                        {g.milestones.map((m, idx) => (
                          <li key={idx}>{m}</li>
                        ))}
                      </ul>
                    </div>
                    {renderEvidencePills(g.evidenceIds)}
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* PRIVACY TAB */}
      {activeTab === "privacy" && (
        <section id="panel-privacy" role="tabpanel" aria-labelledby="tab-privacy" className="stack">
          <div className="card row-between">
            <div>
              <h2>Privacy Controls</h2>
              <p className="muted">
                Private records, derived insights referencing them, and chat history are strictly excluded from Year Story generation.
                Toggling any record immediately invalidates an existing story.
              </p>
            </div>
            <div className="row">
              <button
                type="button"
                className="btn btn-sm"
                disabled={records.length === 0}
                onClick={() => setAllPrivacy(false)}
              >
                Mark All Public
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={records.length === 0}
                onClick={() => setAllPrivacy(true)}
              >
                Mark All Private
              </button>
            </div>
          </div>

          <div className="card">
            {records.length === 0 ? (
              <p className="muted">No records loaded yet.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Date</th>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td><span className="pill pill-ev">{r.id}</span></td>
                        <td>{r.date}</td>
                        <td>{r.title}</td>
                        <td>
                          <span className={`pill ${r.isPrivate ? "pill-private" : ""}`}>
                            {r.isPrivate ? "Private (Excluded)" : "Public (Included)"}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`btn btn-sm ${r.isPrivate ? "" : "btn-danger"}`}
                            onClick={() => toggleRecordPrivacy(r.id)}
                          >
                            {r.isPrivate ? "Make Public" : "Make Private"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* YEAR STORY TAB */}
      {activeTab === "story" && (
        <section id="panel-story" role="tabpanel" aria-labelledby="tab-story" className="stack">
          <div className="card stack">
            <div className="row-between">
              <div>
                <h2>Shareable Year Story</h2>
                <p className="muted">
                  Generated strictly from non-private records and public-only insights. Unfiltered chat history is never sent.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={publicCount === 0 || loadingAction !== null}
                onClick={runYearStory}
              >
                {loadingAction === "story" ? (
                  <>
                    <span className="spinner" /> Writing…
                  </>
                ) : (
                  "Generate Year Story"
                )}
              </button>
            </div>
            <div className="row">
              <span className="pill pill-ev">{publicCount} public record(s) included</span>
              <span className="pill pill-private">{privateCount} private record(s) excluded</span>
              <span className="pill">
                {privacyAudit.excludedInsights.length} private-linked insight(s) excluded
              </span>
              <span className="pill">Chat history excluded</span>
            </div>
          </div>

          {storyInvalidated && (
            <div className="banner banner-warn" role="alert">
              Your previous Year Story was invalidated because privacy settings changed. Regenerate to reflect your updated privacy selections.
            </div>
          )}

          {!story ? (
            <div className="card">
              <p className="muted">
                {publicCount === 0
                  ? "Mark at least one record as Public in the Privacy tab to generate a shareable story."
                  : "Click 'Generate Year Story' to create a shareable narrative safe for friends or social media."}
              </p>
            </div>
          ) : (
            <article className="card stack" style={{ borderColor: "var(--emerald-border)" }}>
              <div className="row-between">
                <div>
                  <h2 style={{ color: "var(--emerald-bright)", marginBottom: 4 }}>{story.title}</h2>
                  <p className="muted" style={{ margin: 0 }}>{story.subtitle}</p>
                </div>
                <div className="row">
                  <button type="button" className="btn btn-sm" onClick={copyStory}>
                    Copy Story
                  </button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={downloadStory}>
                    Download .md
                  </button>
                </div>
              </div>
              <div className="story-body">{story.narrative}</div>
              {story.highlights.length > 0 && (
                <div>
                  <h3>Highlights</h3>
                  <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
                    {story.highlights.map((h, i) => (
                      <li key={i} style={{ marginBottom: 4 }}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}
              {story.closingReflection && (
                <blockquote
                  style={{
                    margin: 0,
                    padding: "12px 16px",
                    borderLeft: "3px solid var(--emerald)",
                    background: "var(--bg-elev)",
                    borderRadius: "0 8px 8px 0",
                    fontStyle: "italic",
                  }}
                >
                  {story.closingReflection}
                </blockquote>
              )}
              <div className="muted" style={{ fontSize: "0.78rem" }}>
                Verified public sources used: {story.includedRecordIds.join(", ")} ·{" "}
                {story.excludedPrivateCount} private record(s) excluded ·{" "}
                {story.excludedInsightCount} derived private insight(s) excluded.
              </div>
            </article>
          )}
        </section>
      )}
    </main>
  );
}
