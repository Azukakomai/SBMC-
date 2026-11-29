from datetime import date, timedelta

import numpy as np

from app.ml.features import FEATURE_NAMES, build_feature_row, build_training_set
from app.models import ConfirmedOrder, DailyLog


def mklog(d, sold, mid=1, produced=None, leftover=0, sold_out=False):
    return DailyLog(menu_item_id=mid, date=d, produced=(produced if produced is not None else sold),
                    sold=sold, leftover=leftover, sold_out_flag=sold_out)


def test_feature_row_shape_and_names():
    target = date(2026, 1, 9)
    hist = [mklog(target - timedelta(days=7 * (i + 1)), 40) for i in range(5)]
    row = build_feature_row(target, hist, confirmed_qty=5, dish_id=2, operating_days={0,1,2,3,4,5}, dish_history=hist)
    assert len(row) == len(FEATURE_NAMES)
    wd = row[FEATURE_NAMES.index("weekday")]
    assert wd == target.weekday()
    assert row[FEATURE_NAMES.index("confirmed_qty")] == 5
    assert row[FEATURE_NAMES.index("dish_id")] == 2
    assert row[FEATURE_NAMES.index("dish_mean")] == 40


def test_no_leakage_uses_only_prior_days():
    target = date(2026, 1, 9)
    hist = [mklog(target - timedelta(days=1), 1000)]  # huge prior day
    # a log ON target date must be ignored
    leaky = hist + [mklog(target, 99999)]
    a = build_feature_row(target, hist, 0, 0, {0}, dish_history=hist)
    b = build_feature_row(target, leaky, 0, 0, {0}, dish_history=leaky)
    assert a == b


def test_training_set_chronological_and_sized():
    base = date(2026, 1, 1)
    logs = [mklog(base + timedelta(days=i), sold=10 + i, mid=1) for i in range(20)]
    X, y, dates, items = build_training_set(logs, [], {0,1,2,3,4,5}, {1: 0}, min_prior_days=1)
    assert X.shape[1] == len(FEATURE_NAMES)
    assert len(y) == 19  # first day has no prior history
    assert dates == sorted(dates)
    assert np.all(y >= 10)
