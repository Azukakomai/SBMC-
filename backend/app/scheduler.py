"""In-app scheduler (optional, single replica). Daily trends refresh + nightly ML retrain."""
from __future__ import annotations

import logging

from sqlalchemy import select

from .config import get_settings
from .database import SessionLocal
from .models import Kitchen
from .ml.registry import train_kitchen_model
from .trends.service import TrendService

log = logging.getLogger("dapurpresisi.scheduler")
settings = get_settings()


def refresh_all_trends() -> None:
    if not settings.trends_enabled:
        return
    db = SessionLocal()
    try:
        kids = [k.id for k in db.scalars(select(Kitchen)).all()]
        svc = TrendService(db)
        for kid in kids:
            try:
                svc.refresh_kitchen(kid)
            except Exception as e:
                log.warning("trends refresh failed kitchen=%s: %s", kid, e)
    finally:
        db.close()


def retrain_all() -> None:
    db = SessionLocal()
    try:
        kitchens = list(db.scalars(select(Kitchen)).all())
        for k in kitchens:
            try:
                train_kitchen_model(db, k.id, k.operating_days or "0,1,2,3,4,5")
            except Exception as e:
                log.warning("retrain failed kitchen=%s: %s", k.id, e)
    finally:
        db.close()


def start_scheduler():
    if not settings.scheduler_enabled:
        return None
    try:
        from apscheduler.schedulers.background import BackgroundScheduler
    except Exception:
        log.warning("APScheduler not installed; scheduler disabled")
        return None
    sched = BackgroundScheduler(daemon=True)
    sched.add_job(refresh_all_trends, "cron", hour=5, minute=0, id="trends")      # early morning
    sched.add_job(retrain_all, "cron", hour=3, minute=30, id="retrain")            # nightly
    sched.start()
    log.info("scheduler started (trends 05:00, retrain 03:30)")
    return sched
