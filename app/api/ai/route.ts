import { NextResponse } from "next/server";
import { AiHttpError } from "@/lib/ai/client";
import { sanitizeIncomingRecords, VALID_ACTIONS } from "@/lib/schemas/validation";
import {
  defaultAiRateLimiter,
  getClientKey,
  MAX_REQUEST_BYTES,
} from "@/lib/security/rate-limiter";
import {
  runAnalyzeService,
  runChallengeService,
  runChatService,
  runPlanService,
  runStoryService,
} from "@/lib/services/ai.service";
import type { AiAction, EvidenceInsight } from "@/types";

export async function POST(req: Request) {
  try {
    const rate = defaultAiRateLimiter.check(getClientKey(req));
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many AI requests. Please wait and retry.", code: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    const rawText = await req.text();
    if (new TextEncoder().encode(rawText).byteLength > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "Request payload exceeds 512 KB limit.", code: "PAYLOAD_TOO_LARGE" },
        { status: 413 }
      );
    }

    let body: Record<string, unknown> | null = null;
    try {
      body = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    const action = body?.action as AiAction;
    if (!body || typeof body !== "object" || !VALID_ACTIONS.has(action)) {
      return NextResponse.json(
        { error: `Unsupported action "${String(action)}".`, code: "INVALID_ACTION" },
        { status: 400 }
      );
    }

    const records = sanitizeIncomingRecords(body.records);
    if (records.length === 0) {
      return NextResponse.json(
        {
          error: "At least one valid record is required.",
          code: "NO_RECORDS",
          hint: "Click 'Try Demo' or import CSV/TXT/JSON/ICS data first.",
        },
        { status: 400 }
      );
    }

    const insights = Array.isArray(body.insights) ? (body.insights as EvidenceInsight[]) : [];
    const headers = { "X-RateLimit-Remaining": String(rate.remaining) };

    if (action === "analyze") {
      return NextResponse.json({ action, analysis: await runAnalyzeService(records) }, { headers });
    }
    if (action === "chat") {
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (!question) {
        return NextResponse.json({ error: "Please enter a question.", code: "MISSING_QUESTION" }, { status: 400 });
      }
      const chatHistory = Array.isArray(body.chatHistory)
        ? (body.chatHistory as Array<{ role: "user" | "assistant"; content: string }>).filter(
            (m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"
          )
        : [];
      return NextResponse.json({ action, reply: await runChatService(records, question, chatHistory) }, { headers });
    }
    if (action === "challenge") {
      const insight = body.insight as EvidenceInsight | undefined;
      const challengeText = typeof body.challengeText === "string" ? body.challengeText.trim() : "";
      if (!insight || typeof insight !== "object" || !challengeText) {
        return NextResponse.json({ error: "Select an insight and enter your challenge.", code: "MISSING_CHALLENGE" }, { status: 400 });
      }
      return NextResponse.json({ action, revisedInsight: await runChallengeService(records, insight, challengeText) }, { headers });
    }
    if (action === "plan") {
      return NextResponse.json({ action, plan: await runPlanService(records, insights) }, { headers });
    }
    return NextResponse.json({ action, story: await runStoryService(records, insights) }, { headers });
  } catch (err) {
    if (err instanceof AiHttpError) {
      return NextResponse.json({ error: err.message, code: err.code, hint: err.hint }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unexpected server error while processing your request.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
