"use client";

import React from "react";
import type { AiAction, YearStory } from "@/types";

interface StoryTabProps {
  publicCount: number;
  privateCount: number;
  excludedInsightCount: number;
  story: YearStory | null;
  storyInvalidated: boolean;
  loadingAction: AiAction | null;
  onGenerate: () => void;
  onCopy: () => void;
  onDownload: () => void;
}

export function StoryTab({
  publicCount,
  privateCount,
  excludedInsightCount,
  story,
  storyInvalidated,
  loadingAction,
  onGenerate,
  onCopy,
  onDownload,
}: StoryTabProps) {
  return (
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
            onClick={onGenerate}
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
          <span className="pill">{excludedInsightCount} private-linked insight(s) excluded</span>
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
              <button type="button" className="btn btn-sm" onClick={onCopy}>
                Copy Story
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={onDownload}>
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
  );
}
