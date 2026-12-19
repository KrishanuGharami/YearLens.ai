"use client";

import React from "react";
import type { YearRecord } from "@/types";

interface EvidenceTabProps {
  records: YearRecord[];
  search: string;
  filter: "all" | "public" | "private";
  highlightedId: string | null;
  onSearchChange: (val: string) => void;
  onFilterChange: (val: "all" | "public" | "private") => void;
  onTogglePrivacy: (id: string) => void;
}

export function EvidenceTab({
  records,
  search,
  filter,
  highlightedId,
  onSearchChange,
  onFilterChange,
  onTogglePrivacy,
}: EvidenceTabProps) {
  return (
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
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <select
            aria-label="Filter by privacy"
            className="select"
            style={{ width: 130 }}
            value={filter}
            onChange={(e) => onFilterChange(e.target.value as "all" | "public" | "private")}
          >
            <option value="all">All</option>
            <option value="public">Public only</option>
            <option value="private">Private only</option>
          </select>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="card">
          <p className="muted">No matching records found.</p>
        </div>
      ) : (
        <div className="stack">
          {records.map((r) => (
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
                    onClick={() => onTogglePrivacy(r.id)}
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
  );
}
