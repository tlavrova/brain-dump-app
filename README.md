# Brain Dump

A personal, AI-powered place to dump thoughts, ideas, tasks, reminders and random notes.
The AI sorts them into categories, pulls out tasks, suggests deadlines, and writes a daily
briefing and a weekly summary.

Works on phones and desktops. Built for one person, ready for more: sign-up is closed
and only allowlisted emails can sign in.

## Status

| Milestone | Scope | State |
|---|---|---|
| [M0](https://github.com/tlavrova/brain-dump-app/issues/1) | Skeleton, CI, email sign-in, empty app | ✅ |
| [M1](https://github.com/tlavrova/brain-dump-app/issues/2) | Capture and Inbox | ✅ |
| [M2](https://github.com/tlavrova/brain-dump-app/issues/3) | AI organize pipeline | ⏳ |
| [M3](https://github.com/tlavrova/brain-dump-app/issues/4) | Views and search | |
| [M4](https://github.com/tlavrova/brain-dump-app/issues/5) | Daily briefing and weekly summary | |
| [M5](https://github.com/tlavrova/brain-dump-app/issues/6) | PWA and home-cluster deploy | |

Architecture, stack and decisions: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Layout

```
backend/    FastAPI app (Python 3.13, uv): src/brain_dump, migrations, tests
frontend/   React + TypeScript + Vite + Tailwind
Dockerfile  one image: builds the frontend, serves it from the API
compose.yaml  local stack: app + Postgres + Mailpit
```

## Run locally

Without Docker (SQLite, sign-in links printed in the terminal):

```bash
cd backend
cp .env.example .env            # set ALLOWED_EMAILS to your email
uv sync
uv run alembic upgrade head
uv run brain-dump               # API on http://127.0.0.1:8000

cd ../frontend                  # in a second terminal
npm install
npm run dev                     # app on http://localhost:5173
```

Sign in with your email, then open the link printed in the backend terminal.

With Docker (Postgres, emails caught by Mailpit):

```bash
ALLOWED_EMAILS=you@example.com docker compose up --build
# App: http://localhost:8000   Sign-in emails: http://localhost:8025
```

## Checks

```bash
cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

Tests use SQLite unless `TEST_DATABASE_URL` points at Postgres (CI does that).
Install the pre-commit hooks once with `uvx pre-commit install`: they run gitleaks and ruff
before every commit.

## Configuration

Settings come from environment variables (see `backend/src/brain_dump/config.py`).
Unsafe development settings (`EMAIL_BACKEND=console`, `COOKIE_SECURE=false`) are refused
when `ENV=prod`, the default.

## License

[MIT](LICENSE)
