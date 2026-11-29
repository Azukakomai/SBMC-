"""FastAPI app factory — DapurPresisi."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .database import init_db
from .routers import auth, imports, ingredients, kitchens, logs, menu, ml, orders, plan, results, status, trends
from .scheduler import start_scheduler

settings = get_settings()

STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    os.makedirs(settings.model_dir, exist_ok=True)
    sched = start_scheduler()
    app.state.scheduler = sched
    yield
    if sched is not None:
        sched.shutdown(wait=False)


app = FastAPI(
    title="DapurPresisi",
    version="0.1.0",
    description="Kitchen production planning: demand forecasting, ML engine, waste & savings, scraped trend signals.",
    lifespan=lifespan,
)

_cors_wildcard = settings.cors_origins == ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _cors_wildcard else settings.cors_origins,
    allow_credentials=not _cors_wildcard,  # '*' + credentials is rejected by browsers; token auth used instead
    allow_methods=["*"],
    allow_headers=["*"],
)

# routers. ingredients MUST come before menu: "/menu/costing" would otherwise match "/menu/{item_id}".
for r in (auth.router, kitchens.router, ingredients.router, menu.router, orders.router, plan.router,
          logs.router, results.router, status.router, imports.router, ml.router, trends.router):
    app.include_router(r)


@app.get("/health", tags=["meta"])
def health():
    return {"status": "ok", "app": settings.app_name, "version": app.version}


# ---- mobile-first static frontend ----
# Prefer the React + shadcn/ui + Magic UI build at frontend/dist; fall back to bundled app/static.
_REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FRONTEND_DIST = os.environ.get("FRONTEND_DIST") or os.path.join(_REPO_ROOT, "frontend", "dist")
SPA_DIR = FRONTEND_DIST if os.path.isdir(FRONTEND_DIST) else STATIC_DIR

if os.path.isdir(STATIC_DIR):
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

if os.path.isdir(SPA_DIR):
    @app.get("/app", include_in_schema=False)
    def app_page():
        return FileResponse(os.path.join(SPA_DIR, "index.html"))

    # SPA catch-all LAST; API routes registered above take precedence.
    app.mount("/", StaticFiles(directory=SPA_DIR, html=True), name="spa")