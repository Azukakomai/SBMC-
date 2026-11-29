"""Results & savings computations (SRS screen 7)."""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import DailyLog, Kitchen, MenuItem

BASELINE_DAYS = 7
MIN_BASELINE_DAYS = 3


def _items(db: Session, kitchen_id: int) -> dict[int, MenuItem]:
    return {m.id: m for m in db.scalars(select(MenuItem).where(MenuItem.kitchen_id == kitchen_id)).all()}


def _logs(db: Session, kitchen_id: int, frm: date, to: date) -> list[DailyLog]:
    return list(db.scalars(
        select(DailyLog).where(DailyLog.kitchen_id == kitchen_id, DailyLog.date >= frm, DailyLog.date <= to)
    ).all())


def _waste_rate(logs: list[DailyLog]) -> float:
    produced = sum(l.produced for l in logs)
    if produced == 0:
        return 0.0
    return sum(l.leftover for l in logs) / produced


def baseline(db: Session, kitchen: Kitchen) -> tuple[float | None, date | None]:
    """Leftover rate before the app was used, and the last date that rate covers.

    If kitchen.app_start_date is set, the baseline is every log before it. Otherwise the baseline is
    the first BASELINE_DAYS days of logs. Returns (None, None) until at least MIN_BASELINE_DAYS days exist.
    """
    if kitchen.app_start_date:
        end = kitchen.app_start_date - timedelta(days=1)
        pre = list(db.scalars(select(DailyLog).where(
            DailyLog.kitchen_id == kitchen.id, DailyLog.date < kitchen.app_start_date)).all())
    else:
        first = db.scalar(select(func.min(DailyLog.date)).where(DailyLog.kitchen_id == kitchen.id))
        if first is None:
            return None, None
        end = first + timedelta(days=BASELINE_DAYS - 1)
        pre = list(db.scalars(select(DailyLog).where(
            DailyLog.kitchen_id == kitchen.id, DailyLog.date <= end)).all())
    if len({l.date for l in pre}) < MIN_BASELINE_DAYS:
        return None, None
    return _waste_rate(pre), end


def baseline_waste_rate(db: Session, kitchen: Kitchen) -> float:
    """Backward-compatible wrapper used by reports."""
    rate, _ = baseline(db, kitchen)
    return rate or 0.0


def summary(db: Session, kitchen: Kitchen, frm: date, to: date) -> dict:
    items = _items(db, kitchen.id)
    logs = _logs(db, kitchen.id, frm, to)
    total_produced = sum(l.produced for l in logs)
    total_sold = sum(l.sold for l in logs)
    total_leftover = sum(l.leftover for l in logs)
    leftover_pct = (total_leftover / total_produced) if total_produced else 0.0

    waste_cost = 0.0
    for l in logs:
        cost = float(items[l.menu_item_id].cost_per_portion) if l.menu_item_id in items else 0.0
        waste_cost += l.leftover * cost

    # Cost avoided: only days AFTER the baseline period, compared with the baseline leftover rate.
    base_rate, base_end = baseline(db, kitchen)
    avoided = 0.0
    if base_rate is not None:
        post = [l for l in logs if base_end is None or l.date > base_end]
        produced_post = sum(l.produced for l in post)
        if produced_post:
            current_post = sum(l.leftover for l in post) / produced_post
            if base_rate > current_post:
                total_cost = sum(float(items[l.menu_item_id].cost_per_portion) * l.produced
                                 for l in post if l.menu_item_id in items)
                avoided = (base_rate - current_post) * produced_post * (total_cost / produced_post)

    stockouts = sum(1 for l in logs if l.sold_out_flag)

    # completeness: a service day is complete when EVERY active dish has a log that day
    active_items = set(db.scalars(
        select(MenuItem.id).where(MenuItem.kitchen_id == kitchen.id, MenuItem.active.is_(True))
    ).all())
    n_dishes = len(active_items) or 1
    op_days = {int(x) for x in (kitchen.operating_days or "").split(",") if x.strip() != ""} or {0, 1, 2, 3, 4, 5}
    expected = set()
    d = frm
    while d <= to:
        if d.weekday() in op_days:
            expected.add(d)
        d += timedelta(days=1)
    items_by_day: dict[date, set] = {}
    for l in logs:
        items_by_day.setdefault(l.date, set()).add(l.menu_item_id)
    complete_days = sum(1 for day in expected if len(items_by_day.get(day, set()) & active_items) >= n_dishes)
    completeness = (complete_days / len(expected)) if expected else 1.0

    return {
        "from_date": frm, "to_date": to,
        "leftover_pct": round(leftover_pct, 4),
        "total_produced": total_produced, "total_sold": total_sold, "total_leftover": total_leftover,
        "waste_cost": round(waste_cost, 2),
        "estimated_cost_avoided": round(max(0.0, avoided), 2),
        "baseline_leftover_pct": round(base_rate, 4) if base_rate is not None else None,
        "stockouts": stockouts,
        "completeness_pct": round(completeness, 4),
        "currency": kitchen.currency or "Rp",
    }


def leftover_timeseries(db: Session, kitchen_id: int, frm: date, to: date) -> list[dict]:
    logs = _logs(db, kitchen_id, frm, to)
    by_day: dict[date, list[DailyLog]] = {}
    for l in logs:
        by_day.setdefault(l.date, []).append(l)
    out = []
    for day in sorted(by_day):
        ls = by_day[day]
        produced = sum(l.produced for l in ls)
        leftover = sum(l.leftover for l in ls)
        out.append({"date": day, "leftover_pct": round((leftover / produced) if produced else 0.0, 4)})
    return out


def by_dish(db: Session, kitchen_id: int, frm: date, to: date) -> list[dict]:
    items = _items(db, kitchen_id)
    logs = _logs(db, kitchen_id, frm, to)
    agg: dict[int, dict] = {}
    for l in logs:
        a = agg.setdefault(l.menu_item_id, {"total_leftover": 0, "total_produced": 0, "waste_cost": 0.0})
        a["total_leftover"] += l.leftover
        a["total_produced"] += l.produced
        cost = float(items[l.menu_item_id].cost_per_portion) if l.menu_item_id in items else 0.0
        a["waste_cost"] += l.leftover * cost
    out = []
    for mid, a in agg.items():
        name = items[mid].name if mid in items else f"item {mid}"
        out.append({
            "menu_item_id": mid, "menu_item_name": name,
            "total_leftover": a["total_leftover"], "total_produced": a["total_produced"],
            "leftover_pct": round((a["total_leftover"] / a["total_produced"]) if a["total_produced"] else 0.0, 4),
            "waste_cost": round(a["waste_cost"], 2),
        })
    out.sort(key=lambda x: x["total_leftover"], reverse=True)
    return out