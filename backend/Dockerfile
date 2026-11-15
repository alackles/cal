FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.10.10 /uv /uvx /bin/

# The venv lives outside /app so the dev bind-mount of ./backend doesn't hide it.
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

# Dev images include pytest/ruff; prod builds pass --build-arg UV_SYNC_ARGS=--no-dev.
ARG UV_SYNC_ARGS=""
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project $UV_SYNC_ARGS

COPY . .

EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
