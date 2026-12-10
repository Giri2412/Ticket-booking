# Eventora
React/Tailwind SPA with FastAPI and persistent SQLite. Booking and cancellation use immediate transactions to prevent concurrent overselling. Money is stored in integer minor units. Event deletion is blocked when booking history exists to preserve records.

## Run locally
Python 3.11+ and Node 22 recommended. In backend: `python -m venv .venv`, activate it, `pip install -r requirements.txt`, `python create_admin.py`, then `uvicorn main:app --reload`. Set JWT_SECRET to a strong stable secret for persistent sessions. In frontend: `npm install`, `npm run dev`. Open http://localhost:5173. API docs: http://localhost:8000/docs. Register normal users through the UI; create events with the administrator account.

## Tests
From backend run `pytest -q`. See test-report.txt. The initial test was committed before implementation and failed on missing module. Current coverage is limited to a lifecycle integration test; expand before submission.

## My AI Usage
ChatGPT generated the initial tests, API, frontend and setup documentation in this conversation. AI accelerated scaffolding and implementation; the candidate must personally review, test and explain the code, and add their own truthful reflection before submission. AI-assisted commits include co-author trailers.

## Submission checklist
Add the complete unedited AI conversation export or public share link to prompts/; capture actual application screenshots; run frontend build and browser tests; review the Git history and extend TDD coverage. No deployment or screenshots have been verified yet. The local development proxy is not a production deployment configuration.
