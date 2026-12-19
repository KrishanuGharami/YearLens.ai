"use client";

import React, { useRef, useState } from "react";
import type { RecordCategory, YearRecord } from "@/types";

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

interface ImportTabProps {
  records: YearRecord[];
  onImportFiles: (files: FileList | null) => Promise<void>;
  onAddPastedNotes: (
    text: string,
    defaults: { date: string; category: RecordCategory; isPrivate: boolean }
  ) => boolean;
  onTryDemo: () => void;
  onGoAnalyze: () => void;
  onGoEvidence: () => void;
  onInspect: (id: string) => void;
}

export function ImportTab({
  records,
  onImportFiles,
  onAddPastedNotes,
  onTryDemo,
  onGoAnalyze,
  onGoEvidence,
  onInspect,
}: ImportTabProps) {
  const [pasteText, setPasteText] = useState("");
  const [pasteDate, setPasteDate] = useState("2026-12-19");
  const [pasteCategory, setPasteCategory] = useState<RecordCategory>("journal");
  const [pastePrivate, setPastePrivate] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleFiles(files: FileList | null) {
    await onImportFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = onAddPastedNotes(pasteText, {
      date: pasteDate,
      category: pasteCategory,
      isPrivate: pastePrivate,
    });
    if (ok) setPasteText("");
  }

  return (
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
              handleFiles(e.dataTransfer.files);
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
              onChange={(e) => handleFiles(e.target.files)}
              className="input"
            />
          </div>
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={onTryDemo}>
              Try Demo (20 Realistic Records)
            </button>
            <button
              type="button"
              className="btn"
              disabled={records.length === 0}
              onClick={onGoAnalyze}
            >
              Go to Analyze →
            </button>
          </div>
        </div>

        <form className="card stack" onSubmit={handlePasteSubmit}>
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
            <button type="button" className="btn btn-sm" onClick={onGoEvidence}>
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
                      <button type="button" className="pill pill-ev" onClick={() => onInspect(r.id)}>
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
  );
}
