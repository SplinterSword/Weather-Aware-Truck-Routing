# syntax=docker/dockerfile:1
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    DJANGO_DEBUG=False

# uv, pinned to the version used locally.
COPY --from=ghcr.io/astral-sh/uv:0.12.2 /uv /uvx /bin/

WORKDIR /app

# Dependency layer: cached until pyproject.toml/uv.lock change.
# --no-install-project: Django runs from /app; the `backend` distribution in
# src/ is not imported at runtime.
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-dev --no-install-project

# Application layer. Explicit copies only: no .env, no db.sqlite3, no src/.
COPY manage.py ./
COPY config ./config
COPY routing ./routing

RUN useradd --create-home --uid 10001 appuser \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

CMD ["/app/.venv/bin/gunicorn", "config.wsgi:application", \
     "--bind", "0.0.0.0:8000", "--workers", "2", \
     "--timeout", "60", "--access-logfile", "-"]
