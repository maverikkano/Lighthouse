# Lighthouse — Tech Stack

| Layer | Stack |
|---|---|
| **Backend** | Python 3.12+ · FastAPI · uvicorn · Pydantic · pydantic-settings · SQLAlchemy · SQLite · uv |
| **Frontend** | React 19 · TypeScript · Tailwind CSS · Zod |
| **Web Extension** | Manifest V3 · WXT · Side Panel · @mozilla/readability · DOMPurify |
| **LLM** | litellm · Pydantic · tiktoken |
| **Testing** | pytest · httpx · vitest · happy-dom · @webext-core/fake-browser |

## Backend
- Python 3.12+
- FastAPI
- uvicorn
- Pydantic
- pydantic-settings
- SQLAlchemy
- SQLite
- uv

## Frontend
- React 19
- TypeScript
- Tailwind CSS
- Zod

## Web Extension
- Manifest V3
- WXT
- Side Panel (`chrome.sidePanel`)
- @mozilla/readability
- DOMPurify
- vitest
- happy-dom
- @webext-core/fake-browser

## LLM
- litellm
- Pydantic
- tiktoken

## Storage
- Backend: SQLite via SQLAlchemy
- Extension: `chrome.storage.local`, `chrome.storage.sync`

## Permissions
`activeTab` · `scripting` · `storage` · `sidePanel`

## Testing
- pytest
- httpx
- vitest
- happy-dom
- @webext-core/fake-browser
