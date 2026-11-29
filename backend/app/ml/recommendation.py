"""Recommendation orchestration — baseline + optional ML + buffer + min_batch + trends."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import ConfirmedOrder, DailyLog, Kitchen, MenuItem
from ..trends.service import TrendService
from .baseline import baseline_estimated_extra, baseline_recommended, confirmed_map
from .features import build_feature_row
from .registry import active_model

settings = get_settings()


@dataclass
class Recommendation:
    menu_item_id: int
    menu_item_name: str
    date: date
    confirmed_orders: int
    estimated_extra: float
    buffer_qty: int
    recommended: int
    min_batch: int
    confidence: str
    reason: str
    engine: str
    trend_velocity: float | None = None


def _confirmed(db: Session, kitchen_id: int, menu_item_id: int, target: date) -> int:
    return sum(
        int(o.qty)
        for o in db.scalars(
            select(ConfirmedOrder).where(
                ConfirmedOrder.kitchen_id == kitchen_id,
                ConfirmedOrder.menu_item_id == menu_item_id,
                ConfirmedOrder.date == target,
            )
        ).all()
    )


def recommend_for_item(
    db: Session,
    kitchen: Kitchen,
    item: MenuItem,
    target_date: date,
    dish_id: int = 0,
    trend_service: TrendService | None = None,
) -> Recommendation:
    kid = kitchen.id
    buffer_pct = float(kitchen.buffer_pct or 0.0)
    op_days = {int(x) for x in (kitchen.operating_days or "").split(",") if x.strip() != ""} or {0, 1, 2, 3, 4, 5}

    confirmed = _confirmed(db, kid, item.id, target_date)

    # history for this dish strictly before target
    hist = list(
        db.scalars(
            select(DailyLog).where(
                DailyLog.kitchen_id == kid,
                DailyLog.menu_item_id == item.id,
                DailyLog.date < target_date,
            ).order_by(DailyLog.date)
        ).all()
    )
    # confirmed map for comparable dates (this dish)
    past_orders = list(
        db.scalars(
            select(ConfirmedOrder).where(ConfirmedOrder.kitchen_id == kid, ConfirmedOrder.menu_item_id == item.id)
        ).all()
    )
    conf_by_date = confirmed_map(past_orders)

    base = baseline_estimated_extra(hist, conf_by_date, target_date, settings.comparable_weeks)

    # trends velocity (neutral 1.0 if unavailable)
    search_v, social_v, trend_velocity = 1.0, 1.0, None
    if settings.trends_enabled and item.track_trends:
        svc = trend_service or TrendService(db)
        search_v, social_v = svc.velocity_for(kid, item.id, target_date)
        trend_velocity = round((search_v + social_v) / 2.0, 4)

    engine = "baseline"
    estimated_extra = base.estimated_extra
    reason = base.reason
    confidence = base.confidence

    # try ML
    loaded = active_model(db, kid)
    if loaded is not None and len(hist) >= settings.min_train_samples:
        model, _mv = loaded
        row = build_feature_row(
            target_date=target_date,
            history=hist,
            confirmed_qty=confirmed,
            dish_id=dish_id,
            operating_days=op_days,
            dish_history=hist,
            search_velocity=search_v,
            social_velocity=social_v,
            days_since_start=len(hist),
        )
        try:
            pred_total = model.predict_total_sold(row)
            estimated_extra = max(0.0, pred_total - confirmed)
            engine = "ml"
            reason = f"ML model (gradient boosting); {base.n_comparable} comparable days; confidence from backtest."
            if confidence != "High":
                confidence = "High"
        except Exception:
            engine = "baseline"
            estimated_extra = base.estimated_extra
            reason = base.reason

    recommended, buffer_qty = baseline_recommended(confirmed, estimated_extra, buffer_pct, item.min_batch or 1)

    return Recommendation(
        menu_item_id=item.id,
        menu_item_name=item.name,
        date=target_date,
        confirmed_orders=confirmed,
        estimated_extra=round(estimated_extra, 3),
        buffer_qty=buffer_qty,
        recommended=recommended,
        min_batch=item.min_batch or 1,
        confidence=confidence,
        reason=reason,
        engine=engine,
        trend_velocity=trend_velocity,
    )


def recommend_plan(db: Session, kitchen: Kitchen, target_date: date) -> list[Recommendation]:
    items = list(
        db.scalars(
            select(MenuItem).where(MenuItem.kitchen_id == kitchen.id, MenuItem.active.is_(True)).order_by(MenuItem.name)
        ).all()
    )
    # stable dish ids matching training
    all_items = list(db.scalars(select(MenuItem).where(MenuItem.kitchen_id == kitchen.id)).all())
    dish_ids = {m.id: i for i, m in enumerate(sorted(all_items, key=lambda m: m.id))}
    svc = TrendService(db)
    return [recommend_for_item(db, kitchen, it, target_date, dish_ids.get(it.id, 0), svc) for it in items]
