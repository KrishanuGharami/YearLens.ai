"use client";

import React, { useState } from "react";
import { EvidencePills } from "@/components/ui/EvidencePills";
import type { AiAction, EvidenceInsight } from "@/types";

interface ChallengeTabProps {
  recordCount: number;
  insights: EvidenceInsight[];
  selectedInsightId: string;
  loadingAction: AiAction | null;
  challengeResult: { original: EvidenceInsight; revised: EvidenceInsight } | null;
  onSelectInsight: (id: string) => void;
  onSubmitChallenge: (customClaim: string, challengeText: string) => Promise<void>;
  onInspect: (id: string) => void;
}

export function ChallengeTab({
  recordCount,
  insights,
  selectedInsightId,
  loadingAction,
  challengeResult,
  onSelectInsight,
  onSubmitChallenge,
  onInspect,
}: ChallengeTabProps) {
  const [customClaim, setCustomClaim] = useState("");
  const [challengeText, setChallengeText] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onSubmitChallenge(customClaim, challengeText);
  }

  return (
    <section id="panel-challenge" role="tabpanel" aria-labelledby="tab-challenge" className="stack">
      <form className="card stack" onSubmit={handleSubmit}>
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
            onChange={(e) => onSelectInsight(e.target.value)}
          >
            <option value="">-- Enter custom claim below --</option>
            {insights.map((i) => (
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
          disabled={recordCount === 0 || loadingAction !== null}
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
            <EvidencePills ids={challengeResult.original.evidenceIds} onInspect={onInspect} />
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
            <EvidencePills
              ids={challengeResult.revised.evidenceIds}
              invalidIds={challengeResult.revised.invalidEvidenceIds}
              onInspect={onInspect}
            />
          </div>
        </div>
      )}
    </section>
  );
}
