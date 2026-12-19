# Requirements Traceability Matrix — YearLens AI

| Requirement | User Interaction | Implementation | Verification Tests |
| --- | --- | --- | --- |
| **1. Import** | Upload CSV/TXT/JSON/ICS, drag & drop, paste notes, or **Try Demo** (20 labeled sample records) | `components/features/ImportTab.tsx`, `lib/services/parser.service.ts`, `lib/services/demo-data.ts`, `hooks/useYearLens.ts` | `tests/unit/parsers.test.ts`, `tests/integration/ai-route.test.ts` |
| **2. Analyze** | Click **Analyze My Year** to identify patterns, achievements, challenges, turning points, blind spots | `components/features/AnalyzeTab.tsx`, `app/api/ai/route.ts`, `lib/services/ai.service.ts`, `lib/ai/prompts.ts`, `lib/ai/client.ts` | `tests/unit/validation.test.ts`, `tests/components/ui-logic.test.ts` |
| **3. Evidence** | Search/filter records; click any `EV-XXX` pill to jump to original source record | `components/features/EvidenceTab.tsx`, `components/ui/EvidencePills.tsx`, `hooks/useYearLens.ts` | `tests/unit/validation.test.ts` |
| **4. AI Chat** | Ask questions including *"Which months drained me most, and why?"* | `components/features/ChatTab.tsx`, `lib/services/ai.service.ts`, `lib/ai/prompts.ts` | `tests/unit/validation.test.ts`, `tests/unit/cache.test.ts` |
| **5. Challenge** | Select insight (or custom claim), submit correction, view revised insight | `components/features/ChallengeTab.tsx`, `lib/services/ai.service.ts`, `lib/ai/prompts.ts` | `tests/unit/validation.test.ts` |
| **6. Future Plan** | Generate realistic goals, weekly action steps, measurable milestones | `components/features/FuturePlanTab.tsx`, `lib/services/ai.service.ts`, `lib/ai/prompts.ts` | `tests/unit/cache.test.ts` |
| **7. Privacy** | Toggle individual/bulk private status; invalidates generated stories immediately | `components/features/PrivacyTab.tsx`, `lib/security/privacy.ts`, `hooks/useYearLens.ts` | `tests/unit/privacy.test.ts`, `tests/integration/ai-route.test.ts` |
| **8. Year Story** | Generate public-only shareable narrative, copy or download `.md` | `components/features/StoryTab.tsx`, `lib/security/privacy.ts`, `lib/services/ai.service.ts` | `tests/unit/privacy.test.ts`, `tests/integration/ai-route.test.ts` |

## Cross-Cutting Engineering Requirements
- **Security (15%):** Server-only `GEMINI_API_KEY` (`lib/ai/client.ts`), sliding-window rate limiter (`lib/security/rate-limiter.ts`), 512 KB API body limit & 2 MB upload limit, delimiter-separated prompt-injection sanitization (`lib/security/privacy.ts`), strict evidence ID verification (`lib/schemas/validation.ts`), safe error responses with no stack traces.
- **Efficiency (15%):** Bounded LRU TTL cache + SHA-256 privacy-scoped keys + in-flight request deduplication (`lib/utils/cache.ts`), transient retry with exponential backoff (`lib/ai/client.ts`), `AbortController` cancellation of stale requests (`hooks/useYearLens.ts`), memoized stats (`hooks/useYearLens.ts`).
- **Accessibility (10%):** Semantic HTML, labeled controls, keyboard arrow-key tab navigation, visible focus rings, skip-to-content link, `aria-live` announcements, and `prefers-reduced-motion` support (`app/globals.css`).
