import { NextResponse } from "next/server";
import { AiHttpError } from "@/lib/ai/client";
import {
  sanitizeIncomingInsights,
  sanitizeIncomingRecords,
  VALID_ACTIONS,
} from "@/lib/schemas/validation";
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
import type { AiAction } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 60;

async function readLimitedBody(req: Request): Promise<string> {
  const reader = req.body?.getReader();
  if (!reader) return "";

  const decoder = new TextDecoder();
  let bytesRead = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new AiHttpError(
          "Request payload exceeds 512 KB limit.",
          413,
          "PAYLOAD_TOO_LARGE"
        );
      }
      body += decoder.decode(value, { stream: true });
    }
    return body + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

export async function POST(req: Request) {
  try {
    const rate = defaultAiRateLimiter.check(getClientKey(req));
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many AI requests. Please wait and retry.", code: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    const contentLength = Number(req.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "Request payload exceeds 512 KB limit.", code: "PAYLOAD_TOO_LARGE" },
        { status: 413 }
      );
    }

    const rawText = await readLimitedBody(req);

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

    const allowedIds = new Set(records.map((record) => record.id));
    const insights = sanitizeIncomingInsights(body.insights, allowedIds);
    const headers = { "X-RateLimit-Remaining": String(rate.remaining) };

    if (action === "analyze") {
      return NextResponse.json({ action, analysis: await runAnalyzeService(records) }, { headers });
    }
    if (action === "chat") {
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (!question || question.length > 800) {
        return NextResponse.json(
          {
            error: question ? "Question must be 800 characters or fewer." : "Please enter a question.",
            code: question ? "QUESTION_TOO_LONG" : "MISSING_QUESTION",
          },
          { status: 400 }
        );
      }
      const chatHistory = Array.isArray(body.chatHistory)
        ? body.chatHistory
            .filter(
              (m): m is { role: "user" | "assistant"; content: string } =>
                Boolean(
                  m &&
                    typeof m === "object" &&
                    ((m as Record<string, unknown>).role === "user" ||
                      (m as Record<string, unknown>).role === "assistant") &&
                    typeof (m as Record<string, unknown>).content === "string"
                )
            )
            .slice(-6)
            .map((m) => ({ ...m, content: m.content.slice(0, 400) }))
        : [];
      return NextResponse.json({ action, reply: await runChatService(records, question, chatHistory) }, { headers });
    }
    if (action === "challenge") {
      const insight = sanitizeIncomingInsights([body.insight], allowedIds)[0];
      const challengeText = typeof body.challengeText === "string" ? body.challengeText.trim() : "";
      if (!insight || !challengeText || challengeText.length > 1000) {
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
