"use client";

import React from "react";

interface EvidencePillsProps {
  ids: string[];
  invalidIds?: string[];
  onInspect: (id: string) => void;
}

export function EvidencePills({ ids, invalidIds, onInspect }: EvidencePillsProps) {
  return (
    <div className="row" style={{ marginTop: 8 }}>
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          className="pill pill-ev"
          onClick={() => onInspect(id)}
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
