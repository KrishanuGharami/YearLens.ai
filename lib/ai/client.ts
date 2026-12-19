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

const TRANSIENT_STATUSES = new Set([429, 502, 503, 504]);
const DEFAULT_MAX_RETRIES = 2;
const REQUEST_TIMEOUT_MS = 45_000;

function cleanEnvValue(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const cleaned = value.trim().replace(/^["']|["']$/g, "").trim();
  return cleaned || undefined;
}

export function getGeminiConfig(): { apiKey: string | undefined; model: string } {
  return {
    apiKey: cleanEnvValue(process.env.GEMINI_API_KEY),
    model: cleanEnvValue(process.env.GEMINI_MODEL) || "gemini-3.5-flash-lite",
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Performs a fetch call with bounded exponential backoff for transient HTTP
 * statuses (429, 502, 503, 504) and network errors. Never retries 4xx errors.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: RetryOptions = {}
): Promise<Response> {
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? 300;
  const fetchFn = options.fetchImpl ?? fetch;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetchFn(url, init);
      if (!TRANSIENT_STATUSES.has(res.status) || attempt === maxRetries) {
        return res;
      }
      await sleep(baseDelayMs * 2 ** attempt);
    } catch (err) {
      lastError = err;
      if (
        attempt === maxRetries ||
        (err instanceof DOMException &&
          (err.name === "AbortError" || err.name === "TimeoutError"))
      ) {
        throw err;
      }
      await sleep(baseDelayMs * 2 ** attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Upstream request failed.");
}

/**
 * Executes a structured-JSON prompt against the server-side Gemini REST API.
 * Includes timeout, bounded transient retries, and strict JSON parsing.
 * Never fabricates responses if credentials are missing or upstream calls fail.
 */
export async function generateStructuredJson(
  prompt: string,
  retryOptions?: RetryOptions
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
  )}:generateContent`;

  const res = await fetchWithRetry(
    endpoint,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_GUARD }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
    retryOptions
  );

  if (!res.ok) {
    const status = res.status >= 400 && res.status < 600 ? res.status : 502;
    let hint: string | undefined;
    try {
      const errJson = (await res.json()) as {
        error?: { status?: string; message?: string };
      };
      const rawMsg = errJson.error?.message ?? errJson.error?.status ?? "";
      if (rawMsg && typeof rawMsg === "string") {
        // Strip anything resembling an API key before returning as a hint.
        hint = rawMsg.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]").slice(0, 220);
      }
    } catch {
      // Ignore non-JSON upstream error bodies to avoid leaking raw responses.
    }
    throw new AiHttpError(
      `Gemini API request failed (${res.status}). Check the server API key, quota, and model configuration.`,
      status,
      "GEMINI_API_ERROR",
      hint
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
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
