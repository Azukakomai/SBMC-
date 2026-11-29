"""Trends router — scrape/refresh + read cached signals."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import User
from ..trends.service import TrendService

router = APIRouter(prefix="/trends", tags=["trends"])


@router.post("/refresh")
def refresh(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Scrape configured providers for all dishes with track_trends=true. Never hard-fails."""
    svc = TrendService(db)
    return svc.refresh_kitchen(kitchen_id_of(user))


@router.get("/signals")
def signals(user: User = Depends(get_current_user), db: Session = Depends(get_db),
            menu_item_id: int | None = None, days: int = 30):
    svc = TrendService(db)
    rows = svc.recent_signals(kitchen_id_of(user), menu_item_id, days)
    return [
        {"source": r.source, "keyword": r.keyword, "menu_item_id": r.menu_item_id, "date": r.date.isoformat(),
         "value": float(r.value), "velocity": float(r.velocity), "fetched_at": r.fetched_at.isoformat() if r.fetched_at else None}
        for r in rows
    ]


@router.get("/velocity/{menu_item_id}")
def velocity(menu_item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from datetime import date
    svc = TrendService(db)
    s, soc = svc.velocity_for(kitchen_id_of(user), menu_item_id, date.today())
    return {"menu_item_id": menu_item_id, "search_velocity": s, "social_velocity": soc}
