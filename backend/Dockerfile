# syntax=docker/dockerfile:1
# DapurPresisi backend — FastAPI + scikit-learn + trends scraping
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/app

# system deps for scipy/sklearn wheels + psycopg2 + reportlab
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential libpq-dev curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./alembic.ini

# non-root + writable data dir for model artifacts + sqlite fallback
RUN useradd --create-home --uid 10001 appuser \
    && mkdir -p /data/models /app/data \
    && chown -R appuser:appuser /app /data
USER appuser

ENV MODEL_DIR=/data/models \
    DATABASE_URL=sqlite:////app/data/dapurpresisi.db

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
