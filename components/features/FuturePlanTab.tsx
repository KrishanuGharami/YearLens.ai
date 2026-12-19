"use client";

import React from "react";
import { EvidencePills } from "@/components/ui/EvidencePills";
import type { AiAction, FuturePlan } from "@/types";

interface FuturePlanTabProps {
  recordCount: number;
  plan: FuturePlan | null;
  loadingAction: AiAction | null;
  onGenerate: () => void;
  onInspect: (id: string) => void;
}

export function FuturePlanTab({
  recordCount,
  plan,
  loadingAction,
  onGenerate,
  onInspect,
}: FuturePlanTabProps) {
  return (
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
          disabled={recordCount === 0 || loadingAction !== null}
          onClick={onGenerate}
        >
          {loadingAction === "plan" ? (
            <>
              <span className="spinner" /> Planning…
            </>
          ) : plan ? (
            "Regenerate Plan"
          ) : (
            "Generate Future Plan"
          )}
        </button>
      </div>

      {!plan ? (
        <div className="card">
          <p className="muted">Click &ldquo;Generate Future Plan&rdquo; to create your evidence-grounded roadmap.</p>
        </div>
      ) : (
        <div className="stack">
          <div className="banner banner-ok" style={{ marginBottom: 0 }}>
            <strong>Guiding Theme:</strong> {plan.theme}
          </div>
          {plan.insufficientEvidenceNotes.length > 0 && (
            <div className="banner banner-warn" style={{ marginBottom: 0 }}>
              <strong>Tracking gaps to close:</strong>{" "}
              {plan.insufficientEvidenceNotes.join(" · ")}
            </div>
          )}
          <div className="grid-2">
            {plan.goals.map((g) => (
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
                <EvidencePills ids={g.evidenceIds} onInspect={onInspect} />
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
