import { SYSTEM_GUARD } from "./prompts.ts";

export class AiHttpError extends Error {
  status: number;
  code: string;
  hint?: string;

  constructor(message: string, status = 500, code = "INTERNAL_ERROR", hint?: string) {
    super(message);
    this.name = "AiHttpError";
    this.status = status;
    this.code = code;
    this.hint = hint;
  }
}

export function getGeminiConfig(): { apiKey: string | undefined; model: string } {
  return {
    apiKey: process.env.GEMINI_API_KEY?.trim(),
    model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
  };
}

export function parseJsonFromGemini(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as Record<string, unknown>;
}

/**
 * Executes a structured-JSON prompt against the server-side Gemini REST API.
 * Never fabricates responses if credentials are missing or the upstream call fails.
 */
export async function generateStructuredJson(
  prompt: string
): Promise<Record<string, unknown>> {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) {
    throw new AiHttpError(
      "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY (and optional GEMINI_MODEL) to yearlens_ai/.env.local and restart.",
      503,
      "MISSING_API_KEY",
      "Copy .env.example to .env.local and set your Gemini API key."
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_GUARD }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new AiHttpError(
      `Gemini API error (${res.status}). ${detail.slice(0, 260) || "Check API key, quota, and GEMINI_MODEL."}`,
      res.status >= 400 && res.status < 600 ? res.status : 502,
      "GEMINI_API_ERROR"
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new AiHttpError(
      "Gemini returned an empty response. Please retry or verify your records.",
      502,
      "EMPTY_RESPONSE"
    );
  }

  try {
    return parseJsonFromGemini(text);
  } catch {
    throw new AiHttpError(
      "Gemini returned non-JSON output. Please retry the request.",
      502,
      "INVALID_JSON"
    );
  }
}
