# Lighthouse — Project

- A Chrome/Brave extension that reads T&C and privacy policies and tells you what they actually mean.
- Positioning: never just click "I agree".
- Status: intent only. Nothing is implemented.
- Stack: see [TECH_STACK.md](./TECH_STACK.md).

## Problem

- Policies are long, legal, and deliberately unreadable.
- Nobody reads them. Everyone clicks agree.
- The risk is real but diffuse — buried in clauses, not stated plainly.
- Existing summary tools paraphrase, which means you can't verify them.

## Stage 1 — Summarize

- Detect whether the current page is a policy or links to one.
- Extract the policy text.
- Send to backend → LLM.
- Return structured findings with **verbatim quotes** and severity per finding.
- Display in the side panel.
- One provider, key server-side via `.env`.

## Stage 2 — Highlight

- Highlight red-flag phrases directly in the page.
- Hover shows the threat behind the fine print.
- User-supplied provider + API key, configured in Options.
- Needs no re-extraction if Stage 1 returns quote offsets.

## Flow

```mermaid
flowchart LR
  A[Current page] --> B[Detect policy]
  B --> C[Extract text]
  C --> D[Chunk by heading]
  D --> E[Backend proxy]
  E --> F[LLM]
  F --> G[Findings + quotes + offsets]
  G --> H[Side panel]
  G -.-> I[Stage 2: in-page highlights]
```

## Layout

```
backend/          FastAPI app
  src/lighthouse/
    main.py       app entry + CORS
    config.py     pydantic-settings from .env
    routers/      analyze endpoint
    services/     llm, chunking, cache, prompts
    models/       request/response schemas
  tests/
  pyproject.toml
extension/        Chrome MV3
  src/
    entrypoints/
      sidepanel/  results UI (runs the analysis)
      options/    settings
      background/ service worker (no LLM calls, no fetch)
    lib/          detector, extractor, api client, cache, types
  tests/
  wxt.config.ts
  package.json
```

- Root holds docs and config only. No source at repo root.
- No `popup/` — the side panel replaces it.

## Milestones

1. Extension reads the current page in a side panel.
2. Policy detection on real sites.
3. Extraction that survives messy markup and multi-page policies.
4. Backend endpoint + one provider end to end.
5. Structured findings rendered with quotes.
6. Cache repeat analyses.

## Extraction Is the Hard Part

- Discovery: anchor scan for `privacy|terms|tos|legal|eula|cookie`, plus `rel="privacy-policy"`.
- Acquisition: the policy usually lives on another origin.
- Extraction: readability is tuned for articles; legal pages are nested clauses.
- Pagination: many policies split across pages.
- The LLM call is the easy part.

### Model & Chunking

- Default model via `.env`: `LLM_MODEL=groq/llama-3.3-70b` (litellm provider string).
- Chunk target: ~6000 tokens, split on section headings. Overlap only when a heading boundary can't be found.
- Findings carry their absolute `offset` into the original text, not an offset into the chunk.
- Aggregate findings across chunks by category; dedupe identical quotes.

## Output Contract

- Findings, not prose.
- Each finding: `category`, `quote`, `offset`, `severity`.
- Quotes are checkable; paraphrases are not.
- Offsets make Stage 2 cheap.
- Risk score computed from severity counts, never invented by the model.

### Category (fixed list)

- `data_collection`
- `third_party_sharing`
- `data_sale`
- `tracking`
- `retention`
- `user_rights`
- `security`
- `biometric`
- `children`
- `arbitration`
- `unilateral_changes`
- `other`

Fixed, not free text. Free text breaks aggregation and UI grouping.

### Severity

| Level | Test |
|---|---|
| `high` | Data leaves the user's control, is sold, or is shared with third parties. Rights are waived. |
| `medium` | Broad or indefinite terms with a stated purpose. Wide discretion reserved by the company. |
| `low` | Standard boilerplate with clear limits. Disclosed and reasonable. |

- Rubric is written into the prompt verbatim — not delegated to the model's judgment.
- Same quote at two severities is a bug, not a judgment call.

### Endpoint

```
POST /api/analyze
```

Request:

```json
{
  "url": "https://example.com/privacy",
  "title": "Privacy Policy",
  "text": "<full policy text>"
}
```

Response:

```json
{
  "url": "https://example.com/privacy",
  "analyzed_at": "2026-09-17T00:00:00Z",
  "cached": false,
  "risk_score": 62,
  "findings": [
    {
      "category": "third_party_sharing",
      "quote": "We may share your information with third-party partners...",
      "offset": 18244,
      "severity": "high"
    }
  ]
}
```

- `offset` is a character index into `text` as sent. The extension holds the same string, so offsets resolve without a second extraction.
- `risk_score` is derived from severity counts in backend code. Never from the model.
- Failures return `{ "error": "...", "detail": "..." }` with a non-200 status.

## Privacy

- Phase 1: policy text transits our proxy. Phase 2: browser → provider directly.
- No policy text in logs, including error paths.
- Cache stores the summary, not the source text.
- No telemetry, no analytics, no accounts.
- Permissions: `activeTab`, `scripting`, `storage`, `sidePanel`. Not `<all_urls>`.
- Backend is self-hostable; proxy is pass-through.

## Constraints

- LLM calls do not run in the MV3 service worker — it dies mid-fetch.
- UI is a side panel, not a popup — popups unmount on blur and kill the request.
- No LangChain.
- No license, no production hardening. Pre-development.

## Out of Scope

- Accounts, sync, or any server-side user data beyond the cache.
- Chrome Web Store submission.
- Non-Chromium browsers.
- Cookie banners, consent automation.
