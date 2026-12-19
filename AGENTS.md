# AGENTS.md — YearLens AI

Guidance for coding agents and contributors working in this repository.

## Commands
- `npm run dev` — start Next.js dev server on `http://localhost:3000`
- `npm test` — run Node built-in test runner across `tests/unit`, `tests/integration`, and `tests/components`
- `npm run typecheck` — run strict `tsc --noEmit`
- `npm run build` — verify production Next.js build

## Conventions & Guardrails
- Keep `GEMINI_API_KEY` and `GEMINI_MODEL` strictly server-side in `lib/ai/client.ts`. Never expose secrets in client components or commit `.env.local`.
- Never fabricate AI responses when `GEMINI_API_KEY` is missing; surface a `503 MISSING_API_KEY` error.
- Keep `app/api/ai/route.ts` thin; place business logic in `lib/services/`, prompts in `lib/ai/prompts.ts`, validation in `lib/schemas/validation.ts`, and privacy/sanitization in `lib/security/privacy.ts`.
- Preserve `.ts` extensions on relative imports inside `lib/` and `tests/` so `node --experimental-strip-types --test` executes without a separate build step.
- Always run `filterForPublicStory()` for shareable Year Stories and never pass chat history into story generation.
- Keep UI components modular under `components/layout/`, `components/features/`, and `components/ui/`.
