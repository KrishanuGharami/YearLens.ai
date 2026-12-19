"use client";

import React from "react";

interface StatsStripProps {
  total: number;
  publicCount: number;
  privateCount: number;
  insightCount: number;
}

export function StatsStrip({
  total,
  publicCount,
  privateCount,
  insightCount,
}: StatsStripProps) {
  return (
    <section className="stats-strip" aria-label="Workspace summary">
      <div className="stat-card">
        <div className="stat-label">Records</div>
        <div className="stat-value">{total}</div>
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
        <div className="stat-value">{insightCount}</div>
      </div>
    </section>
  );
}
