# AGENTS.md

## What this is
Lighthouse — a Chrome/Brave MV3 extension that reads T&C / privacy policies and returns
structured findings with verbatim quotes. **Intent only — nothing is implemented.**
Do not assume build/test/lint commands, scripts, or config exist; create them when you add code.

Sources of truth (read before changing design):
- `PROJECT.md` — architecture, output contract, constraints, milestones.
- `TECH_STACK.md` — pinned stack.
- `README.md` — feature scope.
If docs conflict with code/config you later add, trust the executable source and fix the docs.

## Layout (put code here, not at repo root)
```
backend/    FastAPI app: src/lighthouse/{main,config,routers,services,models}, tests/, pyproject.toml
extension/  Chrome MV3 via WXT: src/entrypoints/{sidepanel,options,background}, src/lib, tests/, wxt.config.ts
```
Root holds docs and config only. There is no `popup/` — the side panel replaces it.
WXT convention: entrypoints live under `src/entrypoints/` (that is `srcDir`), not loose in `src/`.

## Commands
Backend — run in `backend/`:
- `uv sync --group dev` — install deps; `uv run pytest` — tests.
- `uv run uvicorn lighthouse.main:app --reload` — dev server. Copy `.env.example` to `.env` first.
- Live model calls need `LLM_API_KEY`; without it, analyze returns 502 and tests use a fake client.

Extension — run in `extension/`:
- `npm install` — installs and runs `wxt prepare` (regenerates `.wxt/` types).
- `npm test` — vitest + happy-dom; `npm run compile` — `tsc --noEmit`.
- `npm run build` — production bundle in `.output/chrome-mv3`; `npm run dev` — WXT dev server.
- Run `npm run compile` after adding entrypoints; `.wxt/` must exist or TS fails.

## Hard constraints (easy to get wrong)
- No LLM calls in the MV3 service worker — it dies mid-fetch. Analyze from the side panel.
- Side panel, not popup — popups unmount on blur and kill the request.
- No LangChain.
- Backend: Python 3.12+, FastAPI, uv, Pydantic/pydantic-settings, SQLAlchemy + SQLite.
- LLM via litellm. Default model from `.env`: `LLM_MODEL=groq/llama-3.3-70b`.

## Output contract (do not drift)
- `POST /api/analyze`; response is **findings, not prose**.
- Each finding: `category`, `quote` (verbatim), `offset` (absolute char index into the `text` sent,
  not the chunk), `severity`.
- `category` is a fixed enum (`PROJECT.md` lists all 12 values). Never free text.
- `severity` rubric (`high`/`medium`/`low`) is written into the prompt verbatim. Same quote at two
  severities is a bug.
- `risk_score` is computed in backend code from severity counts — never produced by the model.
- Chunk ~6000 tokens on section headings; aggregate by category across chunks and dedupe quotes.

## Privacy rules (treat as requirements, not nice-to-haves)
- Never log policy text, including error paths.
- Cache stores the summary, not the source text.
- No telemetry, analytics, or accounts.
- Extension permissions: `activeTab`, `scripting`, `storage`, `sidePanel` — **not** `<all_urls>`.

## Notes
- `CLAUDE.md` is gitignored; keep agent guidance here.
- Do not `git push`/commit unless asked. Current active branch: `backend-services`.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Use `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Use the single-context domain-doc layout. See `docs/agents/domain.md`.
