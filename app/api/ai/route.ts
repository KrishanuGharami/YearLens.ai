import { NextResponse } from "next/server";
import { AiHttpError } from "@/lib/ai/client";
import {
  sanitizeIncomingRecords,
  VALID_ACTIONS,
} from "@/lib/schemas/validation";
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
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON request body.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    const action = body.action as AiAction;
    if (!VALID_ACTIONS.has(action)) {
      return NextResponse.json(
        {
          error: `Unsupported action "${String(action)}". Use analyze, chat, challenge, plan, or story.`,
          code: "INVALID_ACTION",
        },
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

    const rawInsights = Array.isArray(body.insights)
      ? (body.insights as EvidenceInsight[])
      : [];

    if (action === "analyze") {
      const analysis = await runAnalyzeService(records);
      return NextResponse.json({ action: "analyze", analysis });
    }

    if (action === "chat") {
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (!question) {
        return NextResponse.json(
          { error: "Please enter a question to ask YearLens AI.", code: "MISSING_QUESTION" },
          { status: 400 }
        );
      }
      const chatHistory = Array.isArray(body.chatHistory)
        ? (body.chatHistory as Array<{ role: "user" | "assistant"; content: string }>).filter(
            (m) =>
              m &&
              (m.role === "user" || m.role === "assistant") &&
              typeof m.content === "string"
          )
        : [];
      const reply = await runChatService(records, question, chatHistory);
      return NextResponse.json({ action: "chat", reply });
    }

    if (action === "challenge") {
      const insight = body.insight as EvidenceInsight | undefined;
      const challengeText =
        typeof body.challengeText === "string" ? body.challengeText.trim() : "";
      if (!insight || typeof insight !== "object" || !challengeText) {
        return NextResponse.json(
          {
            error: "Select an insight and enter your correction or challenge.",
            code: "MISSING_CHALLENGE",
          },
          { status: 400 }
        );
      }
      const revisedInsight = await runChallengeService(records, insight, challengeText);
      return NextResponse.json({ action: "challenge", revisedInsight });
    }

    if (action === "plan") {
      const plan = await runPlanService(records, rawInsights);
      return NextResponse.json({ action: "plan", plan });
    }

    // Story action deliberately ignores body.chatHistory
    const story = await runStoryService(records, rawInsights);
    return NextResponse.json({ action: "story", story });
  } catch (err) {
    if (err instanceof AiHttpError) {
      return NextResponse.json(
        { error: err.message, code: err.code, hint: err.hint },
        { status: err.status }
      );
    }
    const error = err as Error;
    return NextResponse.json(
      {
        error: error.message || "Unexpected server error while calling Gemini.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}
