"""Small status endpoint for the Home screen: is tomorrow's plan approved, is today logged."""
from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import DailyLog, MenuItem, PlanApproval, User

router = APIRouter(tags=["status"])


@router.get("/status")
def day_status(today: date | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    kid = kitchen_id_of(user)
    d = today or date.today()
    approved = db.scalar(select(PlanApproval.id).where(
        PlanApproval.kitchen_id == kid, PlanApproval.date == d + timedelta(days=1))) is not None
    active = set(db.scalars(select(MenuItem.id).where(MenuItem.kitchen_id == kid, MenuItem.active.is_(True))).all())
    logged = set(db.scalars(select(DailyLog.menu_item_id).where(DailyLog.kitchen_id == kid, DailyLog.date == d)).all())
    return {
        "plan": "approved" if approved else "pending",
        "log": "done" if active and active <= logged else "pending",
        "demo": False,
    }