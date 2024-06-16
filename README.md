# Lighthouse

Never just click "I agree"! A browser extension that guides you through murky waters of T&C and Privacy policies of companies.

## Features
- Stage 1
  - Chrome/Brave web extension reads the current webpage
  - Identifies if there is terms & conditions or privacy policy on the page.
  - Extracts the text content of the identified policy.
  - Sends the policy extraction to a backend API.
  - The backend api passes it to an LLM provider (eg. Groq)
  - The LLM returns a summary of the policy. 
  - This summary is then sent back to the extension and displayed to the user.
 - Option to customize the LLM provider along with API key.
 - Option to customize the prompt for the LLM.

- Stage 2
  - Key phrases highlighted in the browser UI which convey a red flag (ex. "We can use your data for marketing" == "We can sell your data to third parties without your consent")
  - On hover, show the fine print's potential threats.

## Tech Stack
- Python (backend)
- LangChain (if required)
- FastAPI
- React (frontend)