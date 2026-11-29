# DapurPresisi

Kitchen production-planning app (from `SRS.md`). Estimates tomorrow's demand per dish, recommends a
production quantity, lets the kitchen approve/edit, logs end-of-day results, reports waste & savings,
and includes a **machine-learning engine** plus **scraped trend signals** (Google search velocity +
social media velocity for a chosen dish).

- **Backend:** FastAPI + SQLAlchemy 2 + PostgreSQL (SQLite local) + scikit-learn
- **ML engine:** transparent rule baseline + gradient boosting, only used if it **beats baseline** out-of-sample
- **Trends:** Google Trends scraping (`pytrends`), Mastodon, Reddit; graceful fallback
- **Deploy:** Docker + docker-compose; cloud-ready
- **Frontend:** mobile-first SPA (no build step)

## Docs

Start here per your request:

1. **[docs/STEPS.md](docs/STEPS.md)** — *list of steps* (build order + verification checklist)
2. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — *system architecture explanation*
3. [docs/ML.md](docs/ML.md) — ML engine details
4. **[docs/TRENDS.md](docs/TRENDS.md)** — **scraping feasibility** for Google search + social velocity (read this)
5. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Docker + cloud deployment

## Quick start (local, no Docker)

```bash
cd backend
python -m venv ../.venv            # on Windows App-Control machines, create venv OUTSIDE the repo
../.venv/bin/pip install -r requirements.txt      # Windows: ..\.venv\Scripts\pip
../.venv/bin/python -m pytest -q                  # run tests
../.venv/bin/uvicorn app.main:app --reload        # http://localhost:8000  (UI at /, docs at /docs)
```

Default DB: `sqlite:///./dapurpresisi.db`. Sample CSVs in [`examples/`](examples/).

## Quick start (Docker)

```bash
cp .env.example .env
# set SECRET_KEY
docker compose up --build         # app :8000 + postgres + auto-migrate
```

## Core API

- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `GET /auth/kitchen`, `POST /auth/staff`
- `GET/PATCH /kitchen`
- `GET/POST /menu`, `GET/PATCH/DELETE /menu/{id}`
- `POST/GET /orders`, `GET /orders/totals`, `DELETE /orders/{id}`
- `GET /plan/{date}`, `POST /plan/{date}/approve`, `POST /plan/override`
- `POST/GET /logs`
- `GET /results/summary`, `/results/leftover-timeseries`, `/results/by-dish`, `/results/export.csv`, `/results/export.pdf`
- `POST /imports/menu`, `POST /imports/daily-logs`, `POST /imports/orders`
- `POST /ml/train`, `GET /ml/status`, `GET /ml/metrics`
- `POST /trends/refresh`, `GET /trends/signals`, `GET /trends/velocity/{menu_item_id}`
- `GET /health`, `GET /docs`

## Feasibility note on scraping

Scraping **is** possible for **Google Trends** (verified live here) and open social APIs (Mastodon);
it is **not** reliably possible for **X/Instagram/TikTok/Facebook** without official API keys, and it
carries **ToS + breakage risk**. The app always works without trends. See [docs/TRENDS.md](docs/TRENDS.md).


## React + shadcn/ui + Magic UI frontend

A React + TypeScript + Vite app in rontend/ (shadcn/ui **Base UI � Nova**, **@magicui** registry) replaces the vanilla UI when its build exists.

```bash
cd frontend && npm ci && npm run build     # -> frontend/dist, served by FastAPI at /
``` 

- Backend serves rontend/dist (env FRONTEND_DIST); falls back to ackend/app/static.
- Root Dockerfile builds both; docker compose up --build.
- MCP for agents: opencode.jsonc (magicuidesign-mcp, shadcn); @magicui registry in rontend/components.json.
