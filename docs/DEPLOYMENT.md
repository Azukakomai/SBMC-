# Deployment (Docker + Cloud)

## Local with Docker Compose

```bash
cp .env.example .env            # set SECRET_KEY etc.
docker compose up --build       # app :8000, postgres :5432, auto-migrate
open http://localhost:8000      # mobile-first UI
open http://localhost:8000/docs # OpenAPI
```

Services: `app` (FastAPI/Uvicorn), `postgres`, `migrate` (`alembic upgrade head`, one-shot),
volumes `pgdata`, `modeldata`. Compose `restart: unless-stopped`, healthchecks.

## Build & run image directly

```bash
docker build -t dapurpresisi ./backend
docker run -p 8000:8000 --env-file .env \
  -e DATABASE_URL=postgresql+psycopg2://user:pass@host:5432/db \
  -v modeldata:/data/models dapurpresisi
```

## Cloud targets (any container platform)

Works on **AWS ECS/Fargate**, **Google Cloud Run**, **Azure Container Apps**, **Fly.io**, **Railway**, **Render**, **DigitalOcean App Platform**:

1. Push image to registry (ECR/GCR/GHCR…).
2. **Managed PostgreSQL**; set `DATABASE_URL` (`postgresql+psycopg2://…`; `?sslmode=require`).
3. Secrets via platform secrets manager; required `SECRET_KEY`; optional trend keys.
4. Run **`alembic upgrade head`** as a release/init job.
5. `GET /health` for liveness/readiness; **one `scheduler` replica** (trends + ML retrain); **app replicas are stateless**; `MODEL_DIR` on durable volume or **S3/GCS**.
6. TLS termination at LB/ingress; restrict CORS; rate limiting.

### Cloud Run note

Cloud Run scales to zero; run scheduler separately (Cloud Scheduler → `POST /trends/refresh`, `POST /ml/train`), use Cloud SQL, store artifacts on GCS, `min-instances=1` if you want the in-app scheduler.

## Environment variables

See `.env.example`. Key ones: `DATABASE_URL`, `SECRET_KEY`, `ENV`, `MODEL_DIR`, `CORS_ORIGINS`,
`TRENDS_ENABLED`, `TRENDS_GEO`, `SCHEDULER_ENABLED`, optional `REDDIT_*`, `BLUESKY_*`, `X_*`, `MASTODON_INSTANCE`.

## CI

lint → `pytest` → `docker build` → `alembic upgrade head` (throwaway DB) → deploy.


## React + shadcn/ui + Magic UI frontend (option 2)

The UI is a React+TS+Vite app in rontend/. Build it and serve from FastAPI (FRONTEND_DIST, default repo rontend/dist):

```bash
cd frontend && npm ci && npm run build
``` 

- **Root Dockerfile** (multi-stage): builds rontend then serves pp/ + rontend/dist; FRONTEND_DIST=/app/frontend/dist. docker compose pp uses it. 
- **backend/Dockerfile** alone serves the legacy vanilla pp/static fallback (no frontend build).
- Dev: 
pm run dev in rontend/ (proxies /api?:8000). 
