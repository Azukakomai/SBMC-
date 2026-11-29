"""Evaluation: rolling-origin backtest, ML vs baseline on identical holdouts."""
from __future__ import annotations

import numpy as np

from ..models import ConfirmedOrder, DailyLog
from .baseline import baseline_estimated_extra, confirmed_map
from .features import FEATURE_NAMES, build_feature_row, _confirmed_lookup


def wape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    denom = float(np.sum(np.abs(y_true)))
    if denom == 0:
        return float("nan")
    return float(np.sum(np.abs(y_true - y_pred)) / denom)


def mae(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    if len(y_true) == 0:
        return float("nan")
    return float(np.mean(np.abs(y_true - y_pred)))


def mape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    mask = np.abs(y_true) > 0
    if not np.any(mask):
        return float("nan")
    return float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / y_true[mask])))


def baseline_predict_total(
    dish_hist: list[DailyLog],
    confirmed_on_map: dict,
    target_date,
    confirmed_qty: int,
    comparable_weeks: int = 4,
) -> float:
    """Baseline predicts TOTAL sold = confirmed + estimated_extra."""
    cmap = {k[1] if isinstance(k, tuple) else k: v for k, v in confirmed_on_map.items()}
    res = baseline_estimated_extra(dish_hist, cmap, target_date, comparable_weeks)
    return confirmed_qty + res.estimated_extra


def rolling_origin_backtest(
    X: np.ndarray,
    y: np.ndarray,
    dates: list,
    items: list[int],
    logs: list[DailyLog],
    orders: list[ConfirmedOrder],
    operating_days: set[int],
    dish_ids: dict[int, int],
    model_factory,
    backtest_days: int = 14,
    comparable_weeks: int = 4,
    velocity_lookup=None,
) -> dict:
    """Train on earlier data, test on last `backtest_days`. Compare ML vs baseline on same test set."""
    if len(y) < backtest_days + 5:
        return {"n_test": 0, "note": "insufficient data for backtest"}

    # split by chronological order of samples
    order_idx = sorted(range(len(y)), key=lambda i: (dates[i], items[i]))
    cut = len(order_idx) - backtest_days
    train_idx = order_idx[:cut]
    test_idx = order_idx[cut:]

    Xtr, ytr = X[train_idx], y[train_idx]
    Xte, yte = X[test_idx], y[test_idx]

    model = model_factory()
    model.fit(Xtr, ytr)
    ml_pred = np.clip(model.predict(Xte), 0, None)

    # baseline on same test rows
    confirmed_keys = _confirmed_lookup(orders)
    # map per-dish history for baseline
    by_dish: dict[int, list[DailyLog]] = {}
    for lg in sorted(logs, key=lambda h: h.date):
        by_dish.setdefault(lg.menu_item_id, []).append(lg)
    # per-dish confirmed map (date -> qty)
    conf_by_dish: dict[int, dict] = {}
    for (mid, d), q in confirmed_keys.items():
        conf_by_dish.setdefault(mid, {})[d] = q

    base_pred = []
    for i in test_idx:
        mid = items[i]
        d = dates[i]
        dish_hist = [h for h in by_dish.get(mid, []) if h.date < d]
        confirmed_qty = conf_by_dish.get(mid, {}).get(d, 0)
        cmap = conf_by_dish.get(mid, {})
        res = baseline_estimated_extra(dish_hist, cmap, d, comparable_weeks)
        base_pred.append(confirmed_qty + res.estimated_extra)
    base_pred_arr = np.clip(np.asarray(base_pred, dtype=float), 0, None)

    return {
        "n_train": int(len(train_idx)),
        "n_test": int(len(test_idx)),
        "ml": {"wape": wape(yte, ml_pred), "mae": mae(yte, ml_pred), "mape": mape(yte, ml_pred)},
        "baseline": {"wape": wape(yte, base_pred_arr), "mae": mae(yte, base_pred_arr), "mape": mape(yte, base_pred_arr)},
    }


def ml_beats_baseline(bt: dict, min_improvement: float) -> bool:
    if not bt or bt.get("n_test", 0) == 0:
        return False
    ml = bt.get("ml", {}).get("wape")
    base = bt.get("baseline", {}).get("wape")
    if ml is None or base is None or np.isnan(ml) or np.isnan(base) or base == 0:
        return False
    return ml < base * (1.0 - min_improvement)
