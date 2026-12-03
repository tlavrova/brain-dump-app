# Architecture and MVP plan

Status: **proposal, waiting for approval.** No code is written yet.

## The idea in one line

Capturing must be instant and must never lose a thought. Organizing happens afterwards, in
the background, and the AI only ever *suggests*: you accept, edit or ignore.

## Core design

```
                    ┌────────────────────── API (FastAPI) ───────────────────────┐
 Web app (React) ──▶│  /captures   /items   /categories   /digests   /search      │
 later: voice,      │        │                                                    │
 share sheet,       │        ▼                                                    │
 email-in, API      │  capture saved raw ──▶ job queue (Postgres) ──┐             │
                    └───────────────────────────────────────────────┼─────────────┘
                                                                    ▼
                    ┌──────────────────────── Worker ─────────────────────────────┐
                    │  pipeline of processors, each one small and replaceable:     │
                    │   split → classify → extract tasks → suggest deadline → embed│
                    │  schedulers: daily briefing, weekly summary                  │
                    │  later: agents, integrations (calendar, tasks, email)        │
                    └──────────────┬───────────────────────────┬──────────────────┘
                                   ▼                           ▼
                         Postgres + pgvector              LLM provider
                   (data, queue, full-text, vectors)   (behind an interface)
```

Five ideas carry the design:

1. **Capture first, AI later.** `POST /captures` stores the raw text and returns at once.
   AI work runs in a worker. A slow or failing LLM never blocks typing.
2. **Captures are the source of truth.** A capture is kept as written. The AI derives
   *items* from it (task, idea, note, reminder, ...). Each item points back to its capture,
   so it can always be re-processed with a better prompt or model.
3. **Suggestions, not decisions.** AI fields (category, deadline, priority) are stored as
   suggestions with a confidence. The user accepts or edits them. Edits are kept and later
   help the AI learn the user's own categories.
4. **One pipeline, many sources.** Voice, share sheet, email-in and integrations are just
   more capture sources. They all end in the same pipeline.
5. **A domain service layer that agents can call.** The API and future agents use the same
   functions (`create_item`, `complete_task`, `search`, ...). An agent is a client of the
   app, not a special case inside it. Exposing these as tools (or an MCP server) is a small
   step later.

## Tech stack (recommended)

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + TypeScript + Vite, Tailwind, shadcn/ui, TanStack Query | Fast to build, clean modern look, good keyboard and mobile support. PWA later. |
| API | Python 3.12, FastAPI, Pydantic, SQLAlchemy 2 (async), Alembic | Strong AI tooling in Python; typed request and response models; OpenAPI generates the TS client. |
| Database | Postgres 16 + pgvector | One store for data, full-text search, vectors and the job queue. |
| Jobs | Postgres-backed queue (e.g. `procrastinate`) + scheduled jobs | No Redis to run; jobs are transactional with the data. |
| AI | Provider interface; default Claude (`claude-haiku-5-5` for classifying, `claude-sonnet-5-5` for briefings), structured output | Cheap model for the frequent work, stronger model for writing. Swappable. |
| Auth | Email magic link + sessions (passkeys later) | No passwords to store. |
| Tooling | uv, ruff, pytest; eslint, vitest, Playwright; pre-commit with gitleaks | Same habits as `brain-dump-bot`. |
| Run | Docker Compose locally (api, worker, web, db); one image for api and worker | Deploy anywhere that runs containers. |
| CI | GitHub Actions: lint, types, tests, build, image | |

Alternative: Next.js + TypeScript end to end (one language, simpler hosting on Vercel).
I recommend Python for the backend because the AI pipeline, evals and future agents are
where most of the work will be, and that work is easier in Python.

## Data model (MVP)

| Table | Main fields |
|---|---|
| `users` | email, timezone, briefing time, settings |
| `captures` | user, raw text, source (`web`, later `voice`, `email`, ...), status (`new`, `processing`, `done`, `failed`), created at |
| `items` | user, capture, kind (`task`, `idea`, `note`, `reminder`, `question`), title, body, category, status, priority, due at, suggested due at, AI confidence, embedding |
| `categories` | user, name, color, created by (`ai` or `user`) |
| `digests` | user, kind (`daily`, `weekly`), period, content (markdown), created at |
| `ai_runs` | step, model, prompt version, tokens, latency, input and output (for debugging and evals) |

## MVP features

1. **Sign in** with an email link.
2. **Quick capture.** One box, focused on load; `⌘K` opens it from anywhere; Enter saves.
   Multi-line dumps are fine: one capture can become several items.
3. **AI organize.** Each capture is split into items, each item gets a kind and a
   category. Tasks get a suggested deadline and priority. Shown as chips to accept or edit.
4. **Views.** Inbox (new and unreviewed), Today, Tasks (by due date), Categories, All.
   Edit, complete, re-categorize, delete.
5. **Daily briefing.** At the user's chosen time, and on demand: what is due, what is
   overdue, what was captured yesterday, three suggested focus tasks.
6. **Weekly summary.** Done, still open, recurring themes, ideas worth coming back to.
7. **Search** with Postgres full-text (semantic search comes next).
8. **Responsive UI.** Phone and desktop from the first screen, light and dark theme.

Not in the MVP: voice, semantic search, integrations, agents, sharing, native apps.

## Milestones

| # | Scope | Done when |
|---|---|---|
| M0 | Repo skeleton, Docker Compose, CI, DB migrations, magic-link auth | Sign in shows an empty app |
| M1 | Capture + Inbox + item CRUD, no AI yet | Thoughts can be saved and edited |
| M2 | Worker + AI pipeline (split, classify, extract tasks, suggest deadline), eval set | A messy dump becomes clean items |
| M3 | Views (Today, Tasks, Categories), search | Daily use is possible |
| M4 | Daily briefing + weekly summary | Briefing arrives at the set time |
| M5 | Polish, PWA install, deploy, security pass | Ready for others to try |

## After the MVP

- **Voice:** record in the browser → speech-to-text → the same pipeline.
- **Smart search:** embeddings in pgvector + full-text, then "ask your notes" answers with
  links to the source items.
- **Integrations:** a connector interface (`sync_in`, `push_out`). First: Google Calendar
  and Tasks, email-in, Telegram.
- **Agents:** the domain service layer exposed as tools; agents for weekly review,
  follow-up nudges and planning the day. Every agent action is logged and can be undone.

## Quality and safety

- Captured text is user content. It is never treated as instructions to the model.
- Every AI step has a versioned prompt, a structured output schema and an eval set.
- Per-user data isolation is enforced in the service layer and tested.
- No secrets in the repo (gitleaks in pre-commit and CI). The repo is public.

## Decisions

1. **Backend: Python + FastAPI.** Next.js end to end was the alternative.
2. **Built for many users, run for one.** Every row has a `user_id` and every query is
   scoped to the signed-in user, with tests for it. Sign-up is closed: only emails on an
   allowlist (`ALLOWED_EMAILS`) get a sign-in link. Opening it to others later means
   changing a setting, not migrating data.
3. **Hosting: GitHub Pages can only serve the frontend.** It hosts static files. The API,
   the worker, Postgres and the LLM key need a server; an API key in browser code would
   be public. Still open: where the backend runs (see below).
4. **License: MIT.** The code is free and public; the data never is. Secrets live only in
   environment variables or sealed secrets, never in the repo (gitleaks checks every
   commit). Personal data stays in your own database.

## Still open: where the backend runs

| Option | Cost | Privacy | Notes |
|---|---|---|---|
| **Home cluster, private through Tailscale** (recommended) | Free | Best: only your devices can reach it | Serves the frontend too, same origin, no CORS. Same setup as the bot. |
| GitHub Pages frontend + home-cluster API on the internet | Free | API is public, protected by login | Needs CORS and cross-site cookies; a bigger attack surface. |
| Hosted (Fly.io, Railway, Render) | Free tiers are small and change often | API is public, protected by login | Nothing to run at home. |

The LLM API is the one running cost in every option: pay per use, likely cents a day
for one person.
