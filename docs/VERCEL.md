# Deploying to Vercel

**Short answer: Vercel hosts the *frontend*. It cannot host my *whole app*.** 

DapurPresisi is a **full-stack** app: a **FastAPI + scikit-learn backend**, a **persistent database** (PostgreSQL),
**background scheduling** (trends scraping + nightly ML retrain), **persistent model artifacts**, and **outbound
scraping**. Vercel is great for the **React/Vite frontend** (`frontend/`), but:

- It has **no Docker** for my backend; my root `Dockerfile` (multi-stage full-stack) targets container platforms.
- Running FastAPI as **Vercel serverless Python** is **not recommended**: request timeouts, no persistent SQLite,
  scikit-learn/scipy size limits, no background scheduler, no durable artifact volume, cold starts. **ML + scraping
  won't work reliably.**
- **Postgres** must be external (Vercel Postgres / Neon / Supabase / managed).

**Recommended:** **Vercel = frontend**; **FastAPI backend = a container/serverless platform** (Fly.io, Render, Railway,
**Google Cloud Run**, AWS **Fargate**, Azure Container Apps, DigitalOcean). Use my root `Dockerfile` for backend, or
keep Vercel frontend + separate backend image.

## Frontend on Vercel

Project root for the Vercel project = **`frontend/`** (or monorepo root with the provided `frontend/vercel.json`).

`frontend/vercel.json` (created): framework `vite`, `buildCommand npm run build`, `outputDirectory dist`, `npm ci`,
SPA rewrite `/(.*)`→`/index.html`, immutable `/assets` cache.

1. `vercel` CLI: `npm i -g vercel`, then `vercel login`, `cd frontend`, `vercel` (or Git-connect in dashboard).
2. **Environment variable**: `VITE_API_BASE=https://<your-backend>` (build-time; my `api.ts` reads it; app calls root
   paths `/auth`, `/menu`, … on that origin; **not** `/api`). Leave empty only if backend serves the app same-origin.
3. **Backend CORS**: set `CORS_ORIGINS=https://<your-app>.vercel.app,https://<your-domain>` on the backend (not `*` in prod).
4. Backend `SECRET_KEY`, `DATABASE_URL=postgresql+psycopg2://…?sslmode=require`, `MODEL_DIR`, `FRONTEND_DIST` unset
   (Vercel serves frontend), `SCHEDULER_ENABLED=true` on **one** backend replica.

## What I could NOT do here

- **No `vercel` CLI installed** (`vercel: not recognized`).
- **No `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`.**
- **No public backend URL** for `VITE_API_BASE`.
- **Cannot actually `vercel deploy`** without your Vercel account auth + a hosted backend. 

I created `frontend/vercel.json` + `frontend/.env.example`. Run the CLI steps above (or `VERCEL_TOKEN=… vercel --token …`)
once your backend is hosted.
