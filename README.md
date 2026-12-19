# YearLens AI — Your Year, Understood

GenAI-powered Year-in-Review analyst built with Next.js App Router, TypeScript, and the server-side Gemini API.

## Features
- **Import:** Upload CSV, TXT/MD, JSON, or ICS files (drag & drop supported) or paste journal notes. Every record gets a unique evidence ID (`EV-001`, ...). Includes **Try Demo** with 20 realistic records across 12 months.
- **Analyze:** Identifies patterns, achievements, challenges, turning points, and blind spots using Gemini with structured JSON output. Every claim is verified against source record IDs and flags insufficient evidence.
- **Evidence:** Search, filter, and inspect original uploaded records. Click any evidence ID pill anywhere in the app to jump straight to its source record.
- **AI Chat:** Ask questions about your year (including *"Which months drained me most, and why?"*) with verified source citations.
- **Challenge:** Dispute or correct any conclusion and re-evaluate it honestly against source records.
- **Future Plan:** Generate realistic goals, weekly action steps, and measurable milestones tied to evidence IDs.
- **Privacy:** Mark any record private. Private records, derived insights referencing them, and unfiltered chat history are strictly excluded from story generation, and privacy changes immediately invalidate existing stories.
- **Year Story:** Generate a shareable narrative from public records only, with copy and Markdown download.

## Setup
```bash
npm install
cp .env.example .env.local
# Add GEMINI_API_KEY (and optional GEMINI_MODEL, default: gemini-2.5-flash)
npm run dev
```

## Checks & Tests
```bash
npm test
npm run typecheck
npm run build
```

## Security Notes
- `GEMINI_API_KEY` is read strictly server-side inside `app/api/ai/route.ts`.
- Untrusted record text is sanitized and wrapped in explicit delimiter tags to resist prompt injection.
- Story generation enforces privacy filtering both client-side and server-side.
