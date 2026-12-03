# 1. Build the frontend to static files.
FROM node:24-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2. Python runtime: the API serves the built frontend from the same origin.
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock backend/.python-version ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/ ./
RUN uv sync --frozen --no-dev
COPY --from=web /web/dist /app/static

RUN useradd --system --uid 10001 app
USER app
ENV PATH="/app/.venv/bin:$PATH" STATIC_DIR=/app/static HOST=0.0.0.0 PORT=8000
EXPOSE 8000
# One replica: running migrations on start is safe.
CMD ["sh", "-c", "alembic upgrade head && exec brain-dump"]
