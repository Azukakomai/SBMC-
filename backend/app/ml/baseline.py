"""Transparent rule-based baseline (SRS).

    estimated_extra = max(0, mean(sold on last N same-weekday logs) - mean(confirmed on those days))
    recommended     = round_up_to_min_batch(confirmed + estimated_extra + buffer_qty, min_batch)
    buffer_qty      = ceil((confirmed + estimated_extra) * buffer_pct)

SRS wording: "average of comparable weekdays, plus confirmed orders, plus a buffer." We split the
average into organic + its own past confirmed to avoid double counting, which yields the same total
when past confirmed ~= current confirmed. Kept fully transparent.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date

from ..models import ConfirmedOrder, DailyLog


@dataclass
class BaselineResult:
    comparable_weekday_avg: float
    past_confirmed_avg: float
    estimated_extra: float
    n_comparable: int
    confidence: str
    reason: str


def round_up_to_min_batch(qty: float, min_batch: int) -> int:
    if min_batch < 1:
        min_batch = 1
    if qty <= 0:
        return 0
    return int(math.ceil(qty / min_batch) * min_batch)


def confidence_from_n(n: int) -> str:
    if n >= 12:
        return "High"
    if n >= 4:
        return "Medium"
    return "Low"


def baseline_estimated_extra(
    history: list[DailyLog],
    confirmed_on: dict[date, int],
    target_date: date,
    comparable_weeks: int = 4,
) -> BaselineResult:
    """Pure function. `history` = DailyLogs for ONE dish strictly before target_date."""
    same_weekday = sorted(
        [h for h in history if h.date < target_date and h.date.weekday() == target_date.weekday()],
        key=lambda h: h.date,
        reverse=True,
    )
    comparable = same_weekday[:comparable_weeks]

    used_fallback = False
    if not comparable:
        recent = sorted([h for h in history if h.date < target_date], key=lambda h: h.date, reverse=True)
        comparable = recent[:14]
        used_fallback = True

    if not comparable:
        return BaselineResult(0.0, 0.0, 0.0, 0, "Low", "No comparable history yet — starting estimate 0.")

    sold_vals = [float(h.sold) for h in comparable]
    conf_vals = [float(confirmed_on.get(h.date, 0)) for h in comparable]
    comparable_avg = sum(sold_vals) / len(sold_vals)
    past_confirmed_avg = sum(conf_vals) / len(conf_vals)
    estimated_extra = max(0.0, comparable_avg - past_confirmed_avg)

    n = len(comparable)
    # confidence reflects total available comparable history, not just the averaging window
    n_available = len(same_weekday) if not used_fallback else len([h for h in history if h.date < target_date])
    weekday_name = target_date.strftime("%A")
    if used_fallback:
        reason = f"Based on your {n} most recent days (no comparable {weekday_name}s yet)."
    else:
        reason = f"Based on the last {n} {weekday_name}s."
    return BaselineResult(comparable_avg, past_confirmed_avg, estimated_extra, n, confidence_from_n(n_available), reason)


def baseline_recommended(
    confirmed: int,
    estimated_extra: float,
    buffer_pct: float,
    min_batch: int,
) -> tuple[int, int]:
    """Return (recommended, buffer_qty)."""
    core = confirmed + max(0.0, estimated_extra)
    buffer_qty = int(math.ceil(core * max(0.0, buffer_pct)))
    recommended = round_up_to_min_batch(core + buffer_qty, min_batch)
    return recommended, buffer_qty


def confirmed_map(orders: list[ConfirmedOrder]) -> dict[date, int]:
    out: dict[date, int] = {}
    for o in orders:
        out[o.date] = out.get(o.date, 0) + int(o.qty)
    return out
