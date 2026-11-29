"""End-of-day log router (SRS screen 6)."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import DailyLog, MenuItem, User
from ..schemas import LogOut, LogSubmit, LogSubmitResponse, LogWarning

router = APIRouter(prefix="/logs", tags=["logs"])


@router.post("", response_model=LogSubmitResponse)
def submit_logs(req: LogSubmit, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    kid = kitchen_id_of(user)
    warnings: list[LogWarning] = []
    saved = 0
    for e in req.entries:
        item = db.get(MenuItem, e.menu_item_id)
        if item is None or item.kitchen_id != kid:
            raise HTTPException(status_code=404, detail=f"Dish {e.menu_item_id} not found")
        if e.sold + e.leftover != e.produced:
            warnings.append(LogWarning(
                menu_item_id=e.menu_item_id,
                message=f"Sold + Leftover ({e.sold}+{e.leftover}) doesn't match Produced ({e.produced}).",
            ))
        existing = db.scalar(select(DailyLog).where(
            DailyLog.kitchen_id == kid, DailyLog.menu_item_id == e.menu_item_id, DailyLog.date == req.date))
        if existing:
            existing.produced, existing.sold, existing.leftover = e.produced, e.sold, e.leftover
            existing.sold_out_flag, existing.sold_out_time = e.sold_out_flag, e.sold_out_time
        else:
            db.add(DailyLog(kitchen_id=kid, menu_item_id=e.menu_item_id, date=req.date, produced=e.produced,
                            sold=e.sold, leftover=e.leftover, sold_out_flag=e.sold_out_flag, sold_out_time=e.sold_out_time))
        saved += 1
    db.commit()
    return LogSubmitResponse(saved=saved, warnings=warnings)


@router.get("", response_model=list[LogOut])
def list_logs(user: User = Depends(get_current_user), db: Session = Depends(get_db),
              date_from: date | None = None, date_to: date | None = None, menu_item_id: int | None = None):
    q = select(DailyLog).where(DailyLog.kitchen_id == kitchen_id_of(user)).order_by(DailyLog.date)
    if date_from:
        q = q.where(DailyLog.date >= date_from)
    if date_to:
        q = q.where(DailyLog.date <= date_to)
    if menu_item_id is not None:
        q = q.where(DailyLog.menu_item_id == menu_item_id)
    return list(db.scalars(q).all())
