"""Tomorrow's Plan router (SRS screen 5) — recommendation + approve/override."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..ml.recommendation import recommend_plan
from ..models import Kitchen, Override, Recommendation, User
from ..models import OVERRIDE_REASONS
from ..schemas import OverrideRequest, PlanCard, PlanResponse

router = APIRouter(prefix="/plan", tags=["plan"])


def _persist(db: Session, kid: int, target: date, cards) -> None:
    for c in cards:
        rec = db.scalar(select(Recommendation).where(
            Recommendation.kitchen_id == kid, Recommendation.menu_item_id == c.menu_item_id, Recommendation.date == target))
        if rec is None:
            rec = Recommendation(kitchen_id=kid, menu_item_id=c.menu_item_id, date=target)
            db.add(rec)
        rec.suggested_qty = c.recommended
        rec.confidence = c.confidence
        rec.reason = c.reason
        rec.engine = c.engine
        rec.confirmed_qty = c.confirmed_orders
        rec.estimated_extra = c.estimated_extra
        rec.buffer_qty = c.buffer_qty
    db.commit()


@router.get("/{target}", response_model=PlanResponse)
def get_plan(target: date, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    kid = kitchen_id_of(user)
    kitchen = db.get(Kitchen, kid)
    cards = recommend_plan(db, kitchen, target)
    _persist(db, kid, target, cards)
    # re-read recommendation ids
    out = []
    for c in cards:
        rec = db.scalar(select(Recommendation).where(
            Recommendation.kitchen_id == kid, Recommendation.menu_item_id == c.menu_item_id, Recommendation.date == target))
        out.append(PlanCard(
            menu_item_id=c.menu_item_id, menu_item_name=c.menu_item_name, date=target,
            confirmed_orders=c.confirmed_orders, estimated_extra=c.estimated_extra, buffer_qty=c.buffer_qty,
            recommended=c.recommended, min_batch=c.min_batch, confidence=c.confidence, reason=c.reason,
            engine=c.engine, trend_velocity=c.trend_velocity, recommendation_id=rec.id if rec else None,
        ))
    return PlanResponse(kitchen_id=kid, date=target, buffer_pct=float(kitchen.buffer_pct or 0.0), cards=out)


@router.post("/{target}/approve", response_model=PlanResponse)
def approve_plan(target: date, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Approve all current recommendations for `target` (no edits)."""
    kid = kitchen_id_of(user)
    kitchen = db.get(Kitchen, kid)
    recs = list(db.scalars(select(Recommendation).where(Recommendation.kitchen_id == kid, Recommendation.date == target)).all())
    if not recs:
        # generate first
        cards = recommend_plan(db, kitchen, target)
        _persist(db, kid, target, cards)
        recs = list(db.scalars(select(Recommendation).where(Recommendation.kitchen_id == kid, Recommendation.date == target)).all())
    return get_plan(target, user, db)


@router.post("/override", status_code=201)
def override(req: OverrideRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    kid = kitchen_id_of(user)
    target = req.date or date.today()
    rec = db.scalar(select(Recommendation).where(
        Recommendation.kitchen_id == kid, Recommendation.menu_item_id == req.menu_item_id, Recommendation.date == target))
    if rec is None:
        raise HTTPException(status_code=404, detail="No recommendation for that dish/date — call GET /plan first")
    reason = req.reason if req.reason in OVERRIDE_REASONS else "other"
    ov = Override(recommendation_id=rec.id, final_qty=req.final_qty, reason=reason)
    db.add(ov)
    db.commit()
    db.refresh(ov)
    return {"id": ov.id, "recommendation_id": rec.id, "final_qty": ov.final_qty, "reason": ov.reason}
