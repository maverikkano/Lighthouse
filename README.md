# Lighthouse

Never just click "I agree"! A browser extension that guides you through murky waters of T&C and Privacy policies of companies.

- **Status:** Stage 1 implemented; Stage 2 partially implemented.
- **Plan:** [PROJECT.md](./PROJECT.md)
- **Stack:** [TECH_STACK.md](./TECH_STACK.md)

## Features
- Stage 1
  - Chrome/Brave web extension reads the current webpage.
  - Identifies if there are terms & conditions or privacy policy on the page.
  - Extracts the text content of the identified policy.
  - Sends the policy extraction to a backend API.
  - The backend API passes it to an LLM provider (an OpenAI-compatible endpoint).
  - The LLM returns structured findings with verbatim quotes, not a prose summary.
  - These findings are sent back to the extension and displayed in a side panel.
  - One provider, key configured server-side via `.env`.

- Stage 2
  - Key phrases highlighted in the browser UI which convey a red flag (ex. "We can use your data for marketing" — which means "We can sell your data to third parties without your consent").
  - On hover, show the potential threats hidden in the fine print.
  - User-supplied LLM provider along with API key.
  - Option to customize the prompt for the LLM.

## Usage

Two ways to run Lighthouse: the backend API directly, or the extension in a browser.

### 1. Backend API

Run in `backend/`:

```bash
uv sync --group dev
cp .env.example .env
# edit .env: set LLM_MODEL, LLM_API_KEY, and LLM_API_BASE for an OpenAI-compatible gateway
uv run uvicorn lighthouse.main:app --reload
```

Analyze a policy:

```bash
curl -s localhost:8000/api/analyze \
  -H 'content-type: application/json' \
  -d '{"url":"https://example.com/privacy","title":"Privacy","text":"We may sell your personal information to data brokers."}'
```

The response carries a `risk_score` and findings, each with `category`, `quote`, `offset`, and `severity`.

### 2. Browser extension

The extension lives in `extension/`, and the backend must be running (default `http://localhost:8000`).

```bash
cd extension
npm install
npm run dev      # opens Chromium with the extension loaded
```

To load it manually instead:

```bash
npm run build
```

Then open `chrome://extensions` (or `brave://extensions`), enable Developer mode, choose **Load unpacked**, and select `extension/.output/chrome-mv3`.

In the browser:

- Open a privacy policy or terms page.
- Click the Lighthouse toolbar icon to open the side panel.
- Press **Analyze this page** to see the risk score and findings; quotes are highlighted in the page (hover a highlight for its category and severity).
- On other pages, press **Find policy links**, then pick a candidate. The browser asks for access to that one site at that moment.
- Change the backend URL in the extension's Options.

## Tests

```bash
cd backend && uv run pytest
cd extension && npm test && npm run compile
```

## Tech Stack
See [TECH_STACK.md](./TECH_STACK.md).