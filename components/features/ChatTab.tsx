"use client";

import React, { useState } from "react";
import { EvidencePills } from "@/components/ui/EvidencePills";
import type { AiAction, ChatMessage } from "@/types";

const SUGGESTED_QUESTIONS = [
  "Which months drained me most, and why?",
  "What habits preceded my best mood and energy weeks?",
  "Where do my records show blind spots or missing evidence?",
];

interface ChatTabProps {
  recordCount: number;
  messages: ChatMessage[];
  loadingAction: AiAction | null;
  onSend: (question: string) => Promise<void>;
  onInspect: (id: string) => void;
}

export function ChatTab({
  recordCount,
  messages,
  loadingAction,
  onSend,
  onInspect,
}: ChatTabProps) {
  const [input, setInput] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    const q = input;
    setInput("");
    await onSend(q);
  }

  return (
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
            disabled={recordCount === 0 || loadingAction !== null}
            onClick={() => onSend(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <div className="chat-box" aria-live="polite">
        {messages.length === 0 ? (
          <p className="muted">
            No questions yet. Try asking &ldquo;Which months drained me most, and why?&rdquo;
          </p>
        ) : (
          messages.map((m) => (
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
              {m.evidenceIds && m.evidenceIds.length > 0 && (
                <EvidencePills
                  ids={m.evidenceIds}
                  invalidIds={m.invalidEvidenceIds}
                  onInspect={onInspect}
                />
              )}
            </div>
          ))
        )}
      </div>

      <form className="row" onSubmit={handleSubmit}>
        <input
          type="text"
          aria-label="Ask a question about your uploaded data"
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          placeholder="Which months drained me most, and why?"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={recordCount === 0 || !input.trim() || loadingAction !== null}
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
  );
}
