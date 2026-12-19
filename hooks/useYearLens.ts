"use client";

import { useMemo, useRef, useState } from "react";
import { DEMO_RECORDS } from "@/lib/services/demo-data";
import { parseTxt, parseUploadedFile } from "@/lib/services/parser.service";
import {
  computePrivacySnapshot,
  filterForPublicStory,
} from "@/lib/security/privacy";
import { MAX_FILE_BYTES } from "@/lib/security/rate-limiter";
import {
  computeMonthlyStats,
  flattenInsights,
  getNextIdStart,
} from "@/lib/utils/date";
import type {
  AiAction,
  AiErrorResponse,
  AnalysisResult,
  ChatMessage,
  EvidenceInsight,
  FuturePlan,
  RecordCategory,
  TabId,
  YearRecord,
  YearStory,
} from "@/types";

export function formatStoryMarkdown(story: YearStory): string {
  return [
    `# ${story.title}`,
    story.subtitle,
    "",
    story.narrative,
    "",
    "## Key Highlights",
    ...story.highlights.map((h) => `- ${h}`),
    "",
    story.closingReflection,
    "",
    "---",
    `Generated with YearLens AI using ${story.includedRecordIds.length} public record(s). (${story.excludedPrivateCount} private record(s) excluded.)`,
  ].join("\n");
}

export function useYearLens() {
  const [activeTab, setActiveTab] = useState<TabId>("import");
  const [records, setRecords] = useState<YearRecord[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [futurePlan, setFuturePlan] = useState<FuturePlan | null>(null);
  const [story, setStory] = useState<YearStory | null>(null);
  const [storyInvalidated, setStoryInvalidated] = useState(false);

  const [loadingAction, setLoadingAction] = useState<AiAction | null>(null);
  const [errorState, setErrorState] = useState<AiErrorResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [evidenceSearch, setEvidenceSearch] = useState("");
  const [evidenceFilter, setEvidenceFilter] = useState<"all" | "public" | "private">("all");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [selectedInsightId, setSelectedInsightId] = useState<string>("");
  const [challengeResult, setChallengeResult] = useState<{
    original: EvidenceInsight;
    revised: EvidenceInsight;
  } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const allInsights = useMemo(() => flattenInsights(analysis), [analysis]);
  const privacyAudit = useMemo(
    () => filterForPublicStory(records, allInsights),
    [records, allInsights]
  );
  const currentPrivacySnapshot = useMemo(
    () => computePrivacySnapshot(records),
    [records]
  );
  const monthlyStats = useMemo(() => computeMonthlyStats(records), [records]);

  const filteredRecords = useMemo(() => {
    const q = evidenceSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (evidenceFilter === "public" && r.isPrivate) return false;
      if (evidenceFilter === "private" && !r.isPrivate) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.content.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.month.toLowerCase().includes(q)
      );
    });
  }, [records, evidenceSearch, evidenceFilter]);

  function clearFeedback() {
    setErrorState(null);
    setNotice(null);
  }

  function cancelPendingAi() {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoadingAction(null);
  }

  function invalidateRecordDerivedData() {
    setAnalysis(null);
    setChatMessages([]);
    setFuturePlan(null);
    setChallengeResult(null);
    setSelectedInsightId("");
    if (story) {
      setStory(null);
      setStoryInvalidated(true);
    }
  }

  function jumpToEvidence(id: string) {
    setEvidenceFilter("all");
    setEvidenceSearch("");
    setHighlightedId(id);
    setActiveTab("evidence");
  }

  function loadDemoData() {
    cancelPendingAi();
    clearFeedback();
    setRecords(DEMO_RECORDS);
    setAnalysis(null);
    setChatMessages([]);
    setFuturePlan(null);
    setStory(null);
    setStoryInvalidated(false);
    setChallengeResult(null);
    setSelectedInsightId("");
    setNotice(
      `Loaded ${DEMO_RECORDS.length} demo records across 12 months (including 2 private records: EV-006 & EV-014). Ready to analyze!`
    );
    setActiveTab("analyze");
  }

  function clearAllData() {
    cancelPendingAi();
    clearFeedback();
    setRecords([]);
    setAnalysis(null);
    setChatMessages([]);
    setFuturePlan(null);
    setStory(null);
    setStoryInvalidated(false);
    setChallengeResult(null);
    setSelectedInsightId("");
    setNotice("Workspace cleared.");
  }

  async function importFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    clearFeedback();
    try {
      let running = [...records];
      let added = 0;
      for (const file of Array.from(files)) {
        if (file.size > MAX_FILE_BYTES) {
          throw new Error(`"${file.name}" exceeds the 2 MB file size limit.`);
        }
        const text = await file.text();
        const parsed = parseUploadedFile(file.name, text, getNextIdStart(running));
        running = [...running, ...parsed];
        added += parsed.length;
      }
      cancelPendingAi();
      invalidateRecordDerivedData();
      setRecords(running);
      setNotice(`Imported ${added} record(s) from ${files.length} file(s).`);
    } catch (err) {
      setErrorState({
        error: err instanceof Error ? err.message : "Failed to parse uploaded file.",
      });
    }
  }

  function addPastedNotes(
    text: string,
    defaults: { date: string; category: RecordCategory; isPrivate: boolean }
  ): boolean {
    clearFeedback();
    if (!text.trim()) {
      setErrorState({ error: "Paste at least one journal note before adding." });
      return false;
    }
    const added = parseTxt(text, "pasted_note.txt", getNextIdStart(records), "paste", defaults);
    cancelPendingAi();
    invalidateRecordDerivedData();
    setRecords((prev) => [...prev, ...added]);
    setNotice(`Added ${added.length} record(s) with unique evidence IDs.`);
    return true;
  }

  function toggleRecordPrivacy(id: string) {
    cancelPendingAi();
    setRecords((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isPrivate: !r.isPrivate } : r))
    );
    if (story) {
      setStory(null);
      setStoryInvalidated(true);
      setNotice("Privacy settings changed — previous Year Story was invalidated.");
    }
  }

  function setAllPrivacy(isPrivate: boolean) {
    cancelPendingAi();
    setRecords((prev) => prev.map((r) => ({ ...r, isPrivate })));
    if (story) {
      setStory(null);
      setStoryInvalidated(true);
      setNotice("Bulk privacy update applied — previous Year Story was invalidated.");
    }
  }

  async function callAi<T>(
    payload: Record<string, unknown>,
    action: AiAction
  ): Promise<T | null> {
    // Cancel any superseded in-flight request before starting a new one.
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    clearFeedback();
    setLoadingAction(action);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, action }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorState({
          error: data.error || `Request failed (${res.status}).`,
          code: data.code,
          hint: data.hint,
        });
        return null;
      }
      return data as T;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return null;
      }
      setErrorState({
        error: err instanceof Error ? err.message : "Network error calling /api/ai.",
      });
      return null;
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoadingAction(null);
      }
    }
  }

  async function runAnalyze() {
    const data = await callAi<{ analysis: AnalysisResult }>({ records }, "analyze");
    if (data?.analysis) {
      setAnalysis(data.analysis);
      const firstInsight = flattenInsights(data.analysis)[0];
      if (firstInsight && !selectedInsightId) setSelectedInsightId(firstInsight.id);
      setNotice(`Analysis complete across ${data.analysis.recordCountUsed} records.`);
    }
  }

  async function sendChat(question: string) {
    const q = question.trim();
    if (!q) return;
    const userMsg: ChatMessage = {
      id: `MSG-${Date.now()}-U`,
      role: "user",
      content: q,
      timestamp: new Date().toLocaleTimeString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);

    const data = await callAi<{
      reply: {
        answer: string;
        evidenceIds: string[];
        invalidEvidenceIds?: string[];
        insufficientEvidence: boolean;
        note?: string;
      };
    }>(
      {
        records,
        question: q,
        chatHistory: chatMessages.slice(-6).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      },
      "chat"
    );

    if (data?.reply) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `MSG-${Date.now()}-A`,
          role: "assistant",
          content: data.reply.answer,
          evidenceIds: data.reply.evidenceIds,
          invalidEvidenceIds: data.reply.invalidEvidenceIds,
          insufficientEvidence: data.reply.insufficientEvidence,
          note: data.reply.note,
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
    }
  }

  async function runChallenge(customClaim: string, challengeText: string) {
    const chosen = allInsights.find((i) => i.id === selectedInsightId);
    const targetInsight: EvidenceInsight | null = chosen
      ? chosen
      : customClaim.trim()
        ? {
            id: "CUSTOM-1",
            section: "patterns",
            title: "User-submitted conclusion",
            summary: customClaim.trim(),
            evidenceIds: [],
            confidence: "low",
            insufficientEvidence: true,
          }
        : null;

    if (!targetInsight || !challengeText.trim()) {
      setErrorState({
        error: "Pick an existing insight (or enter a claim) and write your challenge.",
      });
      return;
    }

    const data = await callAi<{ revisedInsight: EvidenceInsight }>(
      { records, insight: targetInsight, challengeText },
      "challenge"
    );

    if (data?.revisedInsight) {
      setChallengeResult({ original: targetInsight, revised: data.revisedInsight });
      if (chosen && analysis) {
        const sec = chosen.section;
        setAnalysis({
          ...analysis,
          [sec]: analysis[sec].map((item) =>
            item.id === chosen.id ? data.revisedInsight : item
          ),
        });
      }
      setNotice("Revised insight generated and grounded against your source records.");
    }
  }

  async function runFuturePlan() {
    const data = await callAi<{ plan: FuturePlan }>(
      { records, insights: allInsights },
      "plan"
    );
    if (data?.plan) {
      setFuturePlan(data.plan);
      setNotice("Future Plan generated with measurable milestones.");
    }
  }

  async function runYearStory() {
    // Client-side privacy filtering before request (enforced again server-side).
    const { publicRecords, safeInsights } = filterForPublicStory(records, allInsights);
    const data = await callAi<{ story: YearStory }>(
      { records: publicRecords, insights: safeInsights },
      "story"
    );
    if (data?.story) {
      setStory({
        ...data.story,
        excludedPrivateCount: privacyAudit.excludedPrivateRecords.length,
        excludedInsightCount: privacyAudit.excludedInsights.length,
        privacySnapshot: currentPrivacySnapshot,
      });
      setStoryInvalidated(false);
      setNotice("Shareable Year Story generated using only public records.");
    }
  }

  async function copyStory() {
    if (!story) return;
    try {
      await navigator.clipboard.writeText(formatStoryMarkdown(story));
      setNotice("Year Story copied to clipboard.");
    } catch (err) {
      setErrorState({
        error: err instanceof Error ? err.message : "Could not copy the Year Story.",
      });
    }
  }

  function downloadStory() {
    if (!story) return;
    const blob = new Blob([formatStoryMarkdown(story)], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "yearlens-story.md";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Downloaded yearlens-story.md.");
  }

  function openChallengeFor(insightId: string) {
    setSelectedInsightId(insightId);
    setActiveTab("challenge");
  }

  return {
    activeTab,
    setActiveTab,
    records,
    analysis,
    allInsights,
    chatMessages,
    futurePlan,
    story,
    storyInvalidated,
    loadingAction,
    errorState,
    notice,
    privacyAudit,
    monthlyStats,
    filteredRecords,
    evidenceSearch,
    setEvidenceSearch,
    evidenceFilter,
    setEvidenceFilter,
    highlightedId,
    selectedInsightId,
    setSelectedInsightId,
    challengeResult,
    jumpToEvidence,
    loadDemoData,
    clearAllData,
    importFiles,
    addPastedNotes,
    toggleRecordPrivacy,
    setAllPrivacy,
    runAnalyze,
    sendChat,
    runChallenge,
    runFuturePlan,
    runYearStory,
    copyStory,
    downloadStory,
    openChallengeFor,
  };
}
