# Requirements — YearLens AI

## Functional Requirements
1. **Import:** Upload CSV, TXT/MD, JSON, and ICS files or paste journal notes. Assign unique evidence IDs (`EV-001`, ...). Include preloaded realistic demo data (**Try Demo**).
2. **Analyze:** Call Gemini API server-side to identify patterns, achievements, challenges, turning points, and blind spots. Reference real evidence IDs and flag insufficient evidence.
3. **Evidence:** Search, filter, and inspect original supporting source records. Clicking any evidence pill jumps straight to that record.
4. **AI Chat:** Answer questions about uploaded records (including *"Which months drained me most, and why?"*) with verified evidence IDs.
5. **Challenge:** Allow users to dispute or correct conclusions and generate revised insights re-evaluated against source records.
6. **Future Plan:** Generate realistic goals, concrete action steps, and measurable milestones linked to evidence IDs.
7. **Privacy:** Allow individual and bulk toggling of private status. Any privacy change immediately invalidates previously generated Year Stories.
8. **Year Story:** Generate a shareable narrative strictly from non-private records and public-only insights, with copy and Markdown download actions.

## Security & Quality Requirements
- Server-only Gemini credentials (`GEMINI_API_KEY`, `GEMINI_MODEL`). Never fabricate AI results when unconfigured.
- Input validation and normalization on all incoming API payloads.
- Prompt-injection resistance via delimiter isolation and tag sanitization.
- Defense-in-depth privacy filtering on both client and server for story generation; chat history is never sent on `story`.
- Strict evidence ID validation against known source records.
- Accessible semantic HTML, labels, focus rings, keyboard-navigable tabs, and high contrast dark emerald UI.
