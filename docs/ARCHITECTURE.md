# Architecture — YearLens AI

YearLens AI uses a single-app Next.js App Router architecture with strict separation between UI presentation, client state hooks, domain services, security/privacy filtering, schema validation, and the server-only Gemini API client.

## Directory Layout
- `app/` — Next.js App Router entry (`page.tsx`, `layout.tsx`, `globals.css`) and the single reusable backend endpoint (`app/api/ai/route.ts`).
- `components/layout/` — App shell (`AppHeader`, `StatsStrip`, `TabNav`).
- `components/features/` — One focused component per workflow tab (`ImportTab`, `AnalyzeTab`, `EvidenceTab`, `ChatTab`, `ChallengeTab`, `FuturePlanTab`, `PrivacyTab`, `StoryTab`).
- `components/ui/` — Shared primitives (`EvidencePills`, `StatusBanner`).
- `hooks/useYearLens.ts` — Client state management, file import, privacy invalidation, AI calls, and story copy/download helpers.
- `lib/ai/` — Server-only Gemini REST client (`client.ts`) and structured JSON prompt builders (`prompts.ts`).
- `lib/services/` — Business logic (`ai.service.ts`, `parser.service.ts`, `demo-data.ts`).
- `lib/schemas/validation.ts` — Action allow-list, evidence ID verification, insight confidence downgrading, and incoming record normalization.
- `lib/security/privacy.ts` — Privacy filtering for shareable stories, privacy snapshot hashing, and prompt-injection delimiter sanitization.
- `lib/utils/date.ts` — Date/month parsing, ID generation, scale clamping, and deterministic monthly mood aggregation.
- `types/index.ts` — Shared TypeScript interfaces and unions.
- `tests/` — Organized into `unit/`, `integration/`, and `components/`.

## Data & Trust Flow
1. User uploads CSV/TXT/JSON/ICS files, pastes journal notes, or loads demo data (`lib/services/parser.service.ts`). Each record receives a unique `EV-XXX` ID.
2. React state (`hooks/useYearLens.ts`) sends typed action requests (`analyze`, `chat`, `challenge`, `plan`, `story`) to `POST /api/ai`.
3. `app/api/ai/route.ts` validates the action and normalizes records via `lib/schemas/validation.ts`, then delegates to `lib/services/ai.service.ts`.
4. For `story`, both client and server execute `filterForPublicStory()` — excluding private records, derived insights referencing private IDs or mentioning private IDs in prose, and never forwarding chat history.
5. Prompt text is wrapped in delimiter tags and sanitized (`lib/security/privacy.ts`) before calling Gemini (`lib/ai/client.ts`).
6. Every returned evidence ID is verified against actual source record IDs; invalid IDs are stripped and insights with zero valid citations are downgraded to `insufficient`.

## Deployment Trust Boundary
- `getClientKey()` uses the rightmost `X-Forwarded-For` value. Deploy behind a trusted proxy that overwrites/appends the observed client address; do not expose the app directly with caller-controlled forwarding headers.
- The in-memory rate limiter is per process. Production deployments with multiple workers or serverless instances should additionally enforce account/IP quotas at the trusted edge.
