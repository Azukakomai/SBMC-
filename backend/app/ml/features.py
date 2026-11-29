"""Leakage-free feature engineering for the ML engine.

Every feature for a target day uses ONLY data strictly before that day. The same builder is used
for training (each historical day as a sample) and serving (target day).
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import numpy as np

from ..models import ConfirmedOrder, DailyLog

FEATURE_NAMES = [
    "weekday",
    "day_of_month",
    "month",
    "week_of_year",
    "is_weekend",
    "operating_day",
    "confirmed_qty",
    "dish_id",
    "dish_mean",
    "dish_median",
    "dish_std",
    "recent_7_mean",
    "recent_28_mean",
    "leftover_rate",
    "sold_out_rate",
    "days_since_start",
    "search_velocity",
    "social_velocity",
]


@dataclass
class FeatureContext:
    operating_days: set[int]
    dish_id: int = 0
    search_velocity: float = 1.0
    social_velocity: float = 1.0


def _safe_stats(vals: list[float]) -> tuple[float, float, float]:
    if not vals:
        return (np.nan, np.nan, np.nan)
    arr = np.asarray(vals, dtype=float)
    return (float(np.mean(arr)), float(np.median(arr)), float(np.std(arr)))


def build_feature_row(
    target_date: date,
    history: list[DailyLog],  # strictly before target_date, any dish order; filtered inside
    confirmed_qty: int,
    dish_id: int,
    operating_days: set[int],
    dish_history: list[DailyLog] | None = None,
    search_velocity: float = 1.0,
    social_velocity: float = 1.0,
    days_since_start: int | None = None,
) -> list[float]:
    """Single feature row. `history` = logs before target_date (for THIS dish unless dish_history given)."""
    dish_hist = dish_history if dish_history is not None else history
    dish_hist = sorted([h for h in dish_hist if h.date < target_date], key=lambda h: h.date)

    sold_vals = [float(h.sold) for h in dish_hist]
    mean, median, std = _safe_stats(sold_vals)

    last7 = [float(h.sold) for h in dish_hist[-7:]]
    last28 = [float(h.sold) for h in dish_hist[-28:]]
    recent_7_mean = float(np.mean(last7)) if last7 else np.nan
    recent_28_mean = float(np.mean(last28)) if last28 else np.nan

    if dish_hist:
        leftover_rate = float(np.mean([ (h.leftover / h.produced) if h.produced else 0.0 for h in dish_hist]))
        sold_out_rate = float(np.mean([1.0 if h.sold_out_flag else 0.0 for h in dish_hist]))
    else:
        leftover_rate = np.nan
        sold_out_rate = np.nan

    if days_since_start is None:
        days_since_start = len(dish_hist)

    wd = target_date.weekday()
    iso_week = target_date.isocalendar().week
    return [
        float(wd),
        float(target_date.day),
        float(target_date.month),
        float(iso_week),
        1.0 if wd >= 5 else 0.0,
        1.0 if wd in operating_days else 0.0,
        float(confirmed_qty),
        float(dish_id),
        mean,
        median,
        std,
        recent_7_mean,
        recent_28_mean,
        leftover_rate,
        sold_out_rate,
        float(days_since_start),
        float(search_velocity),
        float(social_velocity),
    ]


def build_training_set(
    logs: list[DailyLog],  # all kitchen logs
    orders: list[ConfirmedOrder],
    operating_days: set[int],
    dish_ids: dict[int, int],  # menu_item_id -> dish_id
    velocity_lookup=None,  # callable(menu_item_id, date) -> (search_velocity, social_velocity)
    min_prior_days: int = 1,
) -> tuple[np.ndarray, np.ndarray, list[date], list[int]]:
    """Construct (X, y, dates, menu_item_ids). Each historical log row becomes a sample; features
    use only prior days. Sorted chronologically for rolling-origin backtests."""
    confirmed = _confirmed_lookup(orders)
    by_dish: dict[int, list[DailyLog]] = {}
    for lg in sorted(logs, key=lambda h: h.date):
        by_dish.setdefault(lg.menu_item_id, []).append(lg)

    # chronological list of all dates to compute days_since_start per dish
    X_rows: list[list[float]] = []
    y_vals: list[float] = []
    out_dates: list[date] = []
    out_items: list[int] = []

    for lg in sorted(logs, key=lambda h: (h.date, h.menu_item_id)):
        dish_hist = [h for h in by_dish.get(lg.menu_item_id, []) if h.date < lg.date]
        if len(dish_hist) < min_prior_days:
            continue
        search_v, social_v = (1.0, 1.0)
        if velocity_lookup is not None:
            search_v, social_v = velocity_lookup(lg.menu_item_id, lg.date)
        row = build_feature_row(
            target_date=lg.date,
            history=dish_hist,
            confirmed_qty=confirmed.get((lg.menu_item_id, lg.date), 0),
            dish_id=dish_ids.get(lg.menu_item_id, 0),
            operating_days=operating_days,
            dish_history=dish_hist,
            search_velocity=search_v,
            social_velocity=social_v,
            days_since_start=len(dish_hist),
        )
        X_rows.append(row)
        y_vals.append(float(lg.sold))
        out_dates.append(lg.date)
        out_items.append(lg.menu_item_id)

    if not X_rows:
        return np.zeros((0, len(FEATURE_NAMES))), np.zeros((0,)), [], []
    return np.asarray(X_rows, dtype=float), np.asarray(y_vals, dtype=float), out_dates, out_items


def _confirmed_lookup(orders: list[ConfirmedOrder]) -> dict[tuple[int, date], int]:
    out: dict[tuple[int, date], int] = {}
    for o in orders:
        key = (o.menu_item_id, o.date)
        out[key] = out.get(key, 0) + int(o.qty)
    return out


def confirmed_on(orders: list[ConfirmedOrder], menu_item_id: int, day: date) -> int:
    return sum(int(o.qty) for o in orders if o.menu_item_id == menu_item_id and o.date == day)
