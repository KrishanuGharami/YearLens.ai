"use client";

import React from "react";
import type { YearRecord } from "@/types";

interface PrivacyTabProps {
  records: YearRecord[];
  onTogglePrivacy: (id: string) => void;
  onSetAllPrivacy: (isPrivate: boolean) => void;
}

export function PrivacyTab({
  records,
  onTogglePrivacy,
  onSetAllPrivacy,
}: PrivacyTabProps) {
  return (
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
            onClick={() => onSetAllPrivacy(false)}
          >
            Mark All Public
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            disabled={records.length === 0}
            onClick={() => onSetAllPrivacy(true)}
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
                        onClick={() => onTogglePrivacy(r.id)}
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
  );
}
