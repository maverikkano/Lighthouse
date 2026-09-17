# Lighthouse

Never just click "I agree"! A browser extension that guides you through murky waters of T&C and Privacy policies of companies.

- **Status:** intent only. Nothing is implemented.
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

## Tech Stack
See [TECH_STACK.md](./TECH_STACK.md).