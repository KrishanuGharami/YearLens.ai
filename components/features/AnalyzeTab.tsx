"use client";

import React from "react";
import { EvidencePills } from "@/components/ui/EvidencePills";
import type { AiAction, AnalysisResult, InsightSection, MonthlyStat } from "@/types";

const SECTION_META: Array<{ key: InsightSection; label: string; desc: string }> = [
  { key: "patterns", label: "Patterns", desc: "Recurring habits, energy cycles, and behaviors." },
  { key: "achievements", label: "Achievements", desc: "Verified wins and concrete progress." },
  { key: "challenges", label: "Challenges", desc: "Draining periods, bottlenecks, and setbacks." },
  { key: "turningPoints", label: "Turning Points", desc: "Moments where trajectory shifted." },
  { key: "blindSpots", label: "Blind Spots", desc: "Gaps, assumptions, or unlogged signals." },
];

interface AnalyzeTabProps {
  recordCount: number;
  analysis: AnalysisResult | null;
  monthlyStats: MonthlyStat[];
  loadingAction: AiAction | null;
  onRunAnalyze: () => void;
  onInspect: (id: string) => void;
  onChallenge: (insightId: string) => void;
}

export function AnalyzeTab({
  recordCount,
  analysis,
  monthlyStats,
  loadingAction,
  onRunAnalyze,
  onInspect,
  onChallenge,
}: AnalyzeTabProps) {
  return (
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
          disabled={recordCount === 0 || loadingAction !== null}
          onClick={onRunAnalyze}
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
                <div
                  key={m.month}
                  className="bar-col"
                  title={`${m.month}: ${m.count} record(s), avg mood ${m.avgMood ? m.avgMood.toFixed(1) : "n/a"}`}
                >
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
            {recordCount === 0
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
                          <span className={`pill ${item.insufficientEvidence ? "pill-warn" : ""}`}>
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
                        <EvidencePills
                          ids={item.evidenceIds}
                          invalidIds={item.invalidEvidenceIds}
                          onInspect={onInspect}
                        />
                        <div style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onChallenge(item.id)}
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
  );
}
