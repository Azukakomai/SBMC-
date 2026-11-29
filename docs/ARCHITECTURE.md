# DapurPresisi — System Architecture

This is **Step 2** of the requested output (companion to [`STEPS.md`](./STEPS.md)).

---

## 1. Overview

DapurPresisi is a kitchen production-planning system. Every evening, confirmed orders for tomorrow
are entered; the system estimates **tomorrow's demand per dish** and recommends a **production
quantity**; the kitchen lead approves or edits it; at end of service staff log **produced / sold /
leftover / sold-out**; the system computes **waste & savings** and feeds results back into a
**machine-learning engine** that improves the next recommendation. An extra external signal —
**social-media & Google search velocity for a chosen dish** — is scraped and fed in as a data source.

```
Confirmed orders + history + external trend signal
        → Recommendation (rule baseline + ML) 
        → Kitchen approves/edits (overrides saved) 
        → Cook 
        → Log results 
        → Waste & savings report 
        → Better next recommendation
```

## 2. High-level components

```
                        ┌──────────────────────────────────────────────┐
                        │                Clients (mobile-first)         │
                        │   Owner   Kitchen lead   Admin / cashier      │
                        └───────────────┬──────────────────────────────┘
                                        │ HTTPS  REST + JWT
                                        ▼
        ┌───────────────────────────────────────────────────────────────┐
        │                        FastAPI app (stateless)                 │
        │  ┌──────────┐  ┌────────────┐  ┌───────────┐  ┌─────────────┐  │
        │  │ Auth/RBAC│  │ API routers│  │ Services  │  │  Scheduler  │  │
        │  │ bcrypt/  │  │ kitchens   │  │ recommend.│  │ (APScheduler)│  │
        │  │ JWT      │  │ menu       │  │ results   │  │ trends+train│  │
        │  │          │  │ orders     │  │ reports   │  │             │  │
        │  │          │  │ plan       │  │ CSV import│  │             │  │
        │  │          │  │ logs       │  │           │  │             │  │
        │  │          │  │ results    │  │           │  │             │  │
        │  │          │  │ ml/trends  │  │           │  │             │  │
        │  └──────────┘  └────────────┘  └───────────┘  └─────────────┘  │
        │                        │                                       │
        │        ┌───────────────┴───────────────┐                       │
        │        ▼                               ▼                       │
        │  ┌────────────────┐            ┌──────────────────┐            │
        │  │  ML ENGINE     │            │ TRENDS PROVIDERS │            │
        │  │ scikit-learn   │            │ Google Trends    │            │
        │  │ HistGradBoost  │            │ (scrape pytrends)│            │
        │  │ baseline +     │            │ Mastodon scrape  │            │
        │  │ rolling-origin │            │ Reddit (OAuth/   │            │
        │  │ backtest       │            │ scrape)          │            │
        │  │ joblib artifacts│           │ Bluesky (API)    │            │
        │  └────────────────┘            │ X/IG (keys only) │            │
        │                                └────────┬─────────┘            │
        └─────────────────────────────────────────┼──────────────────────┘
                        │ SQLAlchemy 2                │ outbound HTTPS scrape
                        ▼                              ▼
                ┌──────────────────┐        ┌──────────────────────┐
                │   PostgreSQL     │        │  Public web sources  │
                │ (SQLite local)   │        │ trends.google.com    │
                │                  │        │ mastodon/reddit/...  │
                └──────────────────┘        └──────────────────────┘
```

## 3. Why FastAPI + Docker (your assumption, confirmed)

- **FastAPI**: async, automatic OpenAPI docs (`/docs`), Pydantic v2 validation, small + fast, ideal for cloud containers. (Confirmed choice.)
- **Docker**: reproducible image; same artifact local/staging/prod. (Confirmed.) Note: Docker isn't installed in this build sandbox, so images are provided but built in CI/cloud.
- **Stateless app + external Postgres + volume for ML artifacts** → horizontal scaling on any cloud.

## 4. Data model

See [`STEPS.md` Phase 2](./STEPS.md). Core entities map 1:1 to the SRS: `Kitchen`, `User`, `MenuItem`,
`ConfirmedOrder`, `DailyLog`, `Recommendation`, `Override`, plus `TrendSignal`, `ModelVersion`.
Money in integer minor units or `NUMERIC`; currency default **Rp**. All rows carry `kitchen_id`
(multi-tenant). Timestamps UTC. `sold_out_time` nullable.

## 5. Request flow (daily loop)

1. **Evening:** `POST /orders` (admin/cashier) → confirmed orders for tomorrow.
2. `GET /plan/{date}` → recommendation service per dish → `Recommendation` rows; returns cards
   (confirmed, estimated extra, buffer, recommended, confidence, reason, engine, trend velocity).
3. **Kitchen lead** `POST /plan/{date}/approve` or `POST /plan/override` → `Override` saved (reason).
4. **Next day end of service:** `POST /logs` → `DailyLog`; validation warning if `sold+leftover != produced`.
5. System recomputes **results**; nightly job **retrains ML** and **refreshes trends**.
6. **Owner:** `GET /results/summary` weekly; CSV/PDF export.

## 6. Machine-learning engine (`app/ml`)

**Goal:** beat the transparent baseline; never silently replace it.

- **Baseline (always available, no ML):** `estimated_extra = max(0, mean(sold on last N same-weekday logs) − mean(confirmed on those days))`; `+ confirmed + buffer`, rounded up to `min_batch`. Matches SRS "average of comparable weekdays + confirmed + buffer".
- **Model:** scikit-learn `HistGradientBoostingRegressor` (NaN-tolerant gradient boosting) trained per kitchen on `DailyLog`, target `sold`.
- **Features (leakage-free, computed only from prior days):** `weekday`, `day_of_month`, `month`, `week_of_year`, `is_weekend`, `operating_day`, `confirmed_qty`, per-dish expanding `mean/median/std` sold, recent-7/28-day means, `leftover_rate`, `sold_out_rate`, `days_since_start`, `dish_id`, **`search_velocity`**, **`social_velocity`**.
- **Training:** rebuild features chronologically; rolling-origin backtest on the last K days; baseline computed identically on the same holdout.
- **Activation rule:** ML is used in production **only if** out-of-sample **WAPE_ml < WAPE_baseline × (1 − ε)** (ε=0.02) and enough samples; otherwise recommendations stay on baseline. SRS: *"add ML only if it beats the baseline."*
- **Serving:** load joblib artifact; `estimated_extra = max(0, predicted_total_sold − confirmed)`.
- **Artifacts:** `ModelVersion` row + file under `MODEL_DIR` (local volume; S3/GCS in cloud).
- **Cold start:** no history → baseline; confidence `Low`.
- **Transparency:** `engine`, `reason`, `confidence`, model metrics exposed via `/ml/status`.

## 7. External trend-signal engine (`app/trends`) — scraping

A `TrendProvider` abstraction; results cached in `TrendSignal`; **graceful fallback** (recommendation
unaffected if scraping fails); rate-limit + backoff + retries; single scheduler/leader for scraping.

- **Google Trends scraping** (`pytrends`, **pin `urllib3<2`**): daily interest series for `trend_keyword`, `geo`, `timeframe`; drop `isPartial`; `velocity = latest / trailing_mean` (+ z-score). No official API; unofficial; may 429; **ToS risk**. **Verified working in this sandbox** ("nasi goreng", geo=ID, 3-month daily).
- **Social media scraping:** Mastodon public search (open; verified reachable); Reddit anonymous scrape blocked (403) → optional **official free OAuth** app; Bluesky public API (403 in sandbox → optional token); **X/Twitter, Instagram, TikTok cannot be reliably scraped** (auth walls, ToS, IP blocks) → only via **official API keys** (paid for X).
- **Output:** `search_velocity`, `social_velocity` per dish per day → ML features + API/UI + `TrendSignal` history.
- **Honest limitation:** scraping is technically possible for Google Trends (and open social APIs) but **not guaranteed**; it breaks when sites change, can be rate-limited/blocked, and may violate site ToS. Where it can't be done, the app still works; use official APIs where offered. See [`TRENDS.md`](./TRENDS.md).

## 8. Results & savings (`app/services/results.py`)

- `leftover_pct = leftover / produced`.
- `waste_cost = leftover × cost_per_portion`.
- `estimated_cost_avoided = max(0, (baseline_leftover_pct − current_leftover_pct) × produced × cost)`, baseline from pre-app (imported) history before `app_start_date`.
- `stockouts` = count of `sold_out_flag`.
- `completeness` = days with complete logs / service days.
- Per-dish overproduction table; leftover-over-time (before vs after app); weekly summary; CSV + PDF export.

## 9. Security

JWT (HS256, short TTL) + bcrypt; RBAC; tenant isolation by `kitchen_id`; Pydantic validation; rate limiting (recommended); secrets via env/secrets manager; `SECRET_KEY` required; CORS allowlist; structured logs (no secrets); CSV import sanitization. Hard lines: never expose cross-kitchen data.

## 10. Cloud deployment

- **Image:** `backend/Dockerfile` (multi-stage, `python:3.12-slim`, non-root, healthcheck).
- **Compose (local/staging):** `app` + `postgres` + `migrate` (`alembic upgrade head`) + volume for artifacts.
- **Cloud:** any container platform; managed Postgres; secrets; `GET /health`; horizontal scale app; scheduler runs as **single replica**; `MODEL_DIR` on durable volume/object storage. See [`DEPLOYMENT.md`](./DEPLOYMENT.md).
- **CI/CD:** lint + `pytest` + `docker build` + `alembic upgrade head` on a throwaway DB.

## 11. Tech stack

| Layer | Choice |
|---|---|
| API | FastAPI + Uvicorn |
| Validation | Pydantic v2 |
| ORM/DB | SQLAlchemy 2 + PostgreSQL (SQLite dev) + Alembic |
| ML | scikit-learn `HistGradientBoostingRegressor` + joblib; custom baseline + backtest |
| Trends | httpx + `pytrends` + `urllib3<2`; Mastodon/Reddit/Bluesky adapters; optional API keys |
| Auth | bcrypt + JWT (python-jose) |
| Scheduler | APScheduler |
| Reports | CSV (stdlib) + reportlab PDF |
| Frontend | mobile-first vanilla SPA (no build step) served at `/` |
| Packaging | Docker + docker-compose |
| Tests | pytest + httpx |
