"use client";

import React from "react";
import { AnalyzeTab } from "@/components/features/AnalyzeTab";
import { ChallengeTab } from "@/components/features/ChallengeTab";
import { ChatTab } from "@/components/features/ChatTab";
import { EvidenceTab } from "@/components/features/EvidenceTab";
import { FuturePlanTab } from "@/components/features/FuturePlanTab";
import { ImportTab } from "@/components/features/ImportTab";
import { PrivacyTab } from "@/components/features/PrivacyTab";
import { StoryTab } from "@/components/features/StoryTab";
import { AppHeader } from "@/components/layout/AppHeader";
import { StatsStrip } from "@/components/layout/StatsStrip";
import { TabNav } from "@/components/layout/TabNav";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { useYearLens } from "@/hooks/useYearLens";

export default function YearLensPage() {
  const vm = useYearLens();
  const publicCount = vm.privacyAudit.publicRecords.length;
  const privateCount = vm.privacyAudit.excludedPrivateRecords.length;

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <main id="main-content" className="app-shell">
      <AppHeader
        hasRecords={vm.records.length > 0}
        onTryDemo={vm.loadDemoData}
        onClear={vm.clearAllData}
      />

      <StatsStrip
        total={vm.records.length}
        publicCount={publicCount}
        privateCount={privateCount}
        insightCount={vm.allInsights.length}
      />

      <TabNav
        activeTab={vm.activeTab}
        privateCount={privateCount}
        onSelect={vm.setActiveTab}
      />

      <StatusBanner errorState={vm.errorState} notice={vm.notice} />

      {vm.activeTab === "import" && (
        <ImportTab
          records={vm.records}
          onImportFiles={vm.importFiles}
          onAddPastedNotes={vm.addPastedNotes}
          onTryDemo={vm.loadDemoData}
          onGoAnalyze={() => vm.setActiveTab("analyze")}
          onGoEvidence={() => vm.setActiveTab("evidence")}
          onInspect={vm.jumpToEvidence}
        />
      )}

      {vm.activeTab === "analyze" && (
        <AnalyzeTab
          recordCount={vm.records.length}
          analysis={vm.analysis}
          monthlyStats={vm.monthlyStats}
          loadingAction={vm.loadingAction}
          onRunAnalyze={vm.runAnalyze}
          onInspect={vm.jumpToEvidence}
          onChallenge={vm.openChallengeFor}
        />
      )}

      {vm.activeTab === "evidence" && (
        <EvidenceTab
          records={vm.filteredRecords}
          search={vm.evidenceSearch}
          filter={vm.evidenceFilter}
          highlightedId={vm.highlightedId}
          onSearchChange={vm.setEvidenceSearch}
          onFilterChange={vm.setEvidenceFilter}
          onTogglePrivacy={vm.toggleRecordPrivacy}
        />
      )}

      {vm.activeTab === "chat" && (
        <ChatTab
          recordCount={vm.records.length}
          messages={vm.chatMessages}
          loadingAction={vm.loadingAction}
          onSend={vm.sendChat}
          onInspect={vm.jumpToEvidence}
        />
      )}

      {vm.activeTab === "challenge" && (
        <ChallengeTab
          recordCount={vm.records.length}
          insights={vm.allInsights}
          selectedInsightId={vm.selectedInsightId}
          loadingAction={vm.loadingAction}
          challengeResult={vm.challengeResult}
          onSelectInsight={vm.setSelectedInsightId}
          onSubmitChallenge={vm.runChallenge}
          onInspect={vm.jumpToEvidence}
        />
      )}

      {vm.activeTab === "plan" && (
        <FuturePlanTab
          recordCount={vm.records.length}
          plan={vm.futurePlan}
          loadingAction={vm.loadingAction}
          onGenerate={vm.runFuturePlan}
          onInspect={vm.jumpToEvidence}
        />
      )}

      {vm.activeTab === "privacy" && (
        <PrivacyTab
          records={vm.records}
          onTogglePrivacy={vm.toggleRecordPrivacy}
          onSetAllPrivacy={vm.setAllPrivacy}
        />
      )}

      {vm.activeTab === "story" && (
        <StoryTab
          publicCount={publicCount}
          privateCount={privateCount}
          excludedInsightCount={vm.privacyAudit.excludedInsights.length}
          story={vm.story}
          storyInvalidated={vm.storyInvalidated}
          loadingAction={vm.loadingAction}
          onGenerate={vm.runYearStory}
          onCopy={vm.copyStory}
          onDownload={vm.downloadStory}
        />
      )}
      </main>
    </>
  );
}
