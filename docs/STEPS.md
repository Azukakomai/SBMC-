# DapurPresisi — Step-by-Step Build & Deploy Plan

This document is **Step 1** of the requested output. It lists every step needed to go from the
SRS (`../SRS.md`) to a working, cloud-deployable app. The companion document
[`ARCHITECTURE.md`](./ARCHITECTURE.md) (Step 2) explains the system architecture.

The app is called **DapurPresisi** (from the SRS). Backend: **FastAPI**. ML: **scikit-learn**.
DB: **PostgreSQL** (SQLite for local dev). Packaging: **Docker**. Frontend: mobile-first web app.

---

## Phase 0 — Prerequisites

- [ ] Install **Python 3.11+** (backend), **Node 20+** (optional, only if you extend the UI), **Docker + Docker Compose**.
- [ ] Choose a cloud target (any of): AWS ECS/Fargate, Google Cloud Run, Azure Container Apps, Fly.io, Railway, Render, DigitalOcean App Platform.
- [ ] Have a managed PostgreSQL instance (or run Postgres in Docker for local/staging).
- [ ] Create `.env` from `.env.example`; set `SECRET_KEY`, `DATABASE_URL`, and any optional trend API keys.

## Phase 1 — Scaffolding

1. Create repo layout: `backend/`, `docs/`, `docker-compose.yml`, `.env.example`.
2. `backend/requirements.txt` with FastAPI, Uvicorn, SQLAlchemy 2, Alembic, Pydantic v2, bcrypt, python-jose, python-multipart, scikit-learn, joblib, pandas, numpy, pytrends, httpx, requests, APScheduler, reportlab.
   - **Pin `urllib3<2`** (required by `pytrends`, see Trends section).
3. `backend/app/main.py` FastAPI app factory; `/health` endpoint; CORS; mount static frontend.
4. `backend/app/config.py` pydantic-settings reading env vars.
5. `backend/app/database.py` SQLAlchemy engine + session; SQLite default `sqlite:///./dapurpresisi.db`, Postgres via `DATABASE_URL`.

## Phase 2 — Data model (SRS "Data to store")

Create SQLAlchemy models + Alembic migrations:

1. `Kitchen(id, name, owner_id, buffer_pct, operating_days, currency, app_start_date, created_at)`.
2. `User(id, kitchen_id, email, phone, name, password_hash, role, created_at)`; roles: `owner`, `kitchen_lead`, `admin`.
3. `MenuItem(id, kitchen_id, name, recipe/ingredients, cost_per_portion, min_batch, active, track_trends, trend_keyword, created_at)`.
4. `ConfirmedOrder(id, kitchen_id, menu_item_id, date, qty, customer, note)`.
5. `DailyLog(id, kitchen_id, menu_item_id, date, produced, sold, leftover, sold_out_flag, sold_out_time, created_at)`; unique(kitchen, item, date).
6. `Recommendation(id, kitchen_id, menu_item_id, date, suggested_qty, confidence, reason, engine, confirmed_qty, estimated_extra, buffer_qty, created_at)`.
7. `Override(id, recommendation_id, final_qty, reason, created_at)`.
8. `TrendSignal(id, kitchen_id, menu_item_id, source, keyword, date, value, velocity, raw, fetched_at)`.
9. `ModelVersion(id, kitchen_id, name, version, trained_at, metrics, artifact_path, active)`.

## Phase 3 — Auth (SRS screen 1: Login / kitchen select)

- `POST /auth/register` → create kitchen + owner user; `POST /auth/login` (email **or** phone + password + kitchen name); `GET /auth/me`.
- JWT bearer tokens; bcrypt password hashing; role checks (`owner`, `kitchen_lead`, `admin`).

## Phase 4 — Menu setup (SRS screen 3)

- CRUD `/menu`; add dish (name, recipe/ingredients, cost per portion, min batch); list + edit.
- Add `track_trends` + `trend_keyword` so a chosen dish ("a certain dish") feeds the trends pipeline.

## Phase 5 — CSV import (SRS setup step 3 + screen 8)

- `POST /imports/menu`, `POST /imports/daily-logs`, `POST /imports/orders` (multipart CSV).
- Validate rows; report `imported` / `skipped` / `errors`. Support starting from zero.

## Phase 6 — Confirmed orders (SRS screen 4)

- CRUD `/orders`; pick date + dish + qty + optional customer/note; `GET /orders?date=` totals per dish.

## Phase 7 — Recommendation engine (SRS screen 5 "Tomorrow's Plan")

`app/services/recommendation.py` + `app/ml/*`. For each dish, for target date:

1. `confirmed` = sum of confirmed orders for the dish on that date.
2. `estimated_extra`:
   - **Baseline (transparent, always available):** mean sold on the last N (default 4) same-weekday `DailyLog`s ("average of comparable weekdays", SRS), with mean past confirmed subtracted to estimate *organic* extra; fallback to recent-days average; `max(0, …)`.
   - **ML (when trained & proven):** scikit-learn model predicts total sold; `estimated_extra = max(0, predicted_total − confirmed)`.
3. `buffer_qty = ceil((confirmed + estimated_extra) * buffer_pct)`.
4. `recommended = confirmed + estimated_extra + buffer_qty`, rounded **up to `min_batch`**; never below 0.
5. `confidence`: `Low` (<4 comparable points), `Medium` (4–11), `High` (≥12 + ML trained & beats baseline).
6. `reason`: human-readable, e.g. "Based on the last 4 Fridays" / "ML model (…) + 3 confirmed".
7. Trends feature: when `track_trends`, `search_velocity`/`social_velocity` feed the ML model (Phase 10).
- `GET /plan/{date}` returns per-dish cards; `POST /plan/{date}/approve`; `POST /plan/override` (save `Override`, optional reason: event/rain/promo/other). Every override is persisted.

## Phase 8 — End-of-day log (SRS screen 6)

- `POST /logs`: per dish `produced`, `sold`, `leftover`, `sold_out_flag`, `sold_out_time`.
- Validation **warning** (not hard error) if `sold + leftover != produced`.
- Big-button mobile UI; target <5 min/day.

## Phase 9 — Results & reporting (SRS screen 7)

- `GET /results/summary`, `/results/leftover-timeseries`, `/results/by-dish`, `GET /results/export.csv`, `GET /results/export.pdf`.
- Metrics: leftover % over time (before vs after app), estimated avoidable cost (Rp), stockout count, % days with complete logs, per-dish overproduction table.
- `estimated_cost_avoided`: `(baseline_leftover_pct − current_leftover_pct) × produced × cost_per_portion`, where baseline comes from pre-app (imported) history before `app_start_date`; clamped ≥ 0.
- Weekly owner summary.

## Phase 10 — ML engine (user requirement; SRS "add ML only if it beats the baseline")

`app/ml/*`:

- `features.py`: leakage-free feature engineering (weekday, month, week-of-year, is_weekend, operating-day, `confirmed_qty`, per-dish expanding mean/median/std of sold, recent-7/28 means, leftover rate, sold-out rate, days-since-start, `search_velocity`, `social_velocity`, dish id).
- `baseline.py`: transparent rule baseline (Phase 7).
- `model.py`: scikit-learn `HistGradientBoostingRegressor` (NaN-tolerant), per kitchen; persist with joblib.
- `evaluate.py`: rolling-origin backtest; compare **ML vs baseline** WAPE/MAE on held-out days.
- `registry.py`: `POST /ml/train`, `GET /ml/status`, `GET /ml/metrics`; **ML is used only if it beats baseline out-of-sample**; otherwise recommendations stay on baseline. Model artifacts stored on disk/volume or object storage (S3/GCS).
- Retrain: nightly scheduled job or manual `POST /ml/train`. Cold start (no data) → baseline only.

## Phase 11 — Trends data source (user requirement; SRS lists this as later add-on)

"Social media / Google search velocity for a certain dish", added as an extra data source.

- `app/trends/*` provider interface + `TrendService`.
- **Google Trends scraping** via `pytrends` (unofficial) → daily interest series for `trend_keyword`, region; `velocity = latest / trailing-mean` (and z-score); drop `isPartial`.
- **Social scraping**: Mastodon public search (open API); Reddit search (anonymous blocked → optional official free OAuth app); Bluesky public API (may be IP-blocked → optional token); X/Twitter + Instagram + TikTok **cannot** be reliably scraped (auth + ToS) → optional official API keys.
- Cache in `TrendSignal`; daily `POST /trends/refresh` + scheduler; rate-limit/backoff; **graceful fallback** — recommendation still works if scraping fails.
- Feed `search_velocity` / `social_velocity` into the ML model; expose in API/UI.
- **Feasibility**: see [`TRENDS.md`](./TRENDS.md). Verified live in this environment for Google Trends ("nasi goreng", geo=ID). Scraping has legal/ToS risk and breakage risk; not guaranteed.

## Phase 12 — Mobile-first UI (SRS "Screens")

- Big-button, minimal-typing SPA served at `/`. Screens: Login/kitchen, Home dashboard (2 big buttons + week stats), Menu, Confirmed orders, **Tomorrow's Plan** (cards, −/+, edit + reason, Approve), **Log Today**, Results, Settings (buffer %, operating days, staff, CSV import, trends).

## Phase 13 — Docker & cloud deployment (user requirement)

- `backend/Dockerfile`: multi-stage, `python:3.12-slim`, non-root, `uvicorn`. Model artifacts + uploads on a mounted volume.
- `docker-compose.yml`: `app` + `postgres` (+ optional `redis`) + one-shot `migrate`. 
- `.env.example`. `GET /health`. Structured logs. 
- Deployment notes in [`DEPLOYMENT.md`](./DEPLOYMENT.md): local `docker compose up`, then cloud (Cloud Run / Fargate / Fly / Railway / Render); managed Postgres; secrets manager; `DATABASE_URL`; TLS; run `alembic upgrade head`; scale stateless app; **do not scale scraping** (single scheduler / leader).
- CI: lint + `pytest` + `docker build` + `alembic check`.

## Phase 14 — Build order (SRS "Build order")

1. Menu setup, daily log, CSV import.
2. Recommendation screen with rule-based logic.
3. Results report.
4. Polished mobile UI.
5. **ML engine** (Phase 10) — only kept if it beats baseline.
6. **Trends scraping** (Phase 11).

## Verification checklist

- [ ] `pytest` green (unit tests for baseline, features, validation, recommendation, results).
- [ ] `GET /health` 200; register → login → menu → order → plan → approve → log → results round-trip.
- [ ] CSV import sample files work.
- [ ] ML: train on synthetic history; confirm backtest metrics + activation rule.
- [ ] Trends: `POST /trends/refresh`; confirm `TrendSignal` rows + graceful fallback when offline.
- [ ] `docker compose up` brings up app + Postgres; `alembic upgrade head`.
