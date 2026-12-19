"use client";

import React from "react";
import type { TabId } from "@/types";

export const WORKFLOW_TABS: Array<{ id: TabId; label: string }> = [
  { id: "import", label: "Import" },
  { id: "analyze", label: "Analyze" },
  { id: "evidence", label: "Evidence" },
  { id: "chat", label: "AI Chat" },
  { id: "challenge", label: "Challenge" },
  { id: "plan", label: "Future Plan" },
  { id: "privacy", label: "Privacy" },
  { id: "story", label: "Year Story" },
];

interface TabNavProps {
  activeTab: TabId;
  privateCount: number;
  onSelect: (tab: TabId) => void;
}

export function TabNav({ activeTab, privateCount, onSelect }: TabNavProps) {
  function handleKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (idx + delta + WORKFLOW_TABS.length) % WORKFLOW_TABS.length;
    const nextTab = WORKFLOW_TABS[nextIdx];
    onSelect(nextTab.id);
    document.getElementById(`tab-${nextTab.id}`)?.focus();
  }

  return (
    <nav className="tablist" role="tablist" aria-label="YearLens AI workflow tabs">
      {WORKFLOW_TABS.map((tab, idx) => (
        <button
          key={tab.id}
          role="tab"
          type="button"
          id={`tab-${tab.id}`}
          tabIndex={activeTab === tab.id ? 0 : -1}
          aria-selected={activeTab === tab.id}
          aria-controls={`panel-${tab.id}`}
          className="tab-btn"
          onClick={() => onSelect(tab.id)}
          onKeyDown={(e) => handleKeyDown(e, idx)}
        >
          {tab.label}
          {tab.id === "privacy" && privateCount > 0 ? ` (${privateCount})` : ""}
        </button>
      ))}
    </nav>
  );
}
