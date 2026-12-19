# YearLens AI — Your Year, Understood

GenAI-powered Year-in-Review analyst built with Next.js App Router, TypeScript, and the server-side Gemini API.

## Project Structure
```text
yearlens_ai/
├── app/
│   ├── page.tsx
│   ├── layout.tsx
│   ├── globals.css
│   └── api/ai/route.ts
├── components/
│   ├── layout/        # AppHeader, StatsStrip, TabNav
│   ├── features/      # Import, Analyze, Evidence, Chat, Challenge, Plan, Privacy, Story tabs
│   └── ui/            # EvidencePills, StatusBanner
├── hooks/
│   └── useYearLens.ts
├── lib/
│   ├── ai/            # client.ts, prompts.ts
│   ├── services/      # ai.service.ts, parser.service.ts, demo-data.ts
│   ├── schemas/       # validation.ts
│   ├── security/      # privacy.ts
│   └── utils/         # date.ts
├── types/
│   └── index.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── components/
├── docs/
│   ├── ARCHITECTURE.md
│   └── REQUIREMENTS.md
├── .env.example
├── .gitignore
├── AGENTS.md
├── README.md
├── next.config.mjs
├── package.json
└── tsconfig.json
```

## Setup
```bash
npm install
cp .env.example .env.local
# Add GEMINI_API_KEY (and optional GEMINI_MODEL, default: gemini-3.5-flash-lite)
npm run dev
```

## Checks & Tests
```bash
npm test
npm run typecheck
npm run build
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for full details.
