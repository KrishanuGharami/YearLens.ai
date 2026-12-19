"use client";

import React from "react";

interface AppHeaderProps {
  hasRecords: boolean;
  onTryDemo: () => void;
  onClear: () => void;
}

export function AppHeader({ hasRecords, onTryDemo, onClear }: AppHeaderProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <h1>
          <span className="brand-dot" aria-hidden="true" />
          YearLens AI
        </h1>
        <p>Your Year, Understood — evidence-grounded review with privacy-first storytelling.</p>
      </div>
      <div className="topbar-actions">
        <button type="button" className="btn btn-primary" onClick={onTryDemo}>
          Try Demo
        </button>
        {hasRecords && (
          <button type="button" className="btn" onClick={onClear}>
            Clear Data
          </button>
        )}
      </div>
    </header>
  );
}
