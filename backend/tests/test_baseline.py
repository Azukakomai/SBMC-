from datetime import date, timedelta

from app.ml.baseline import baseline_estimated_extra, baseline_recommended, round_up_to_min_batch
from app.models import DailyLog


def mklog(d, sold, menu_item_id=1, produced=None, leftover=0):
    return DailyLog(menu_item_id=menu_item_id, date=d, produced=(produced if produced is not None else sold),
                    sold=sold, leftover=leftover, sold_out_flag=False)


def test_round_up_to_min_batch():
    assert round_up_to_min_batch(53, 1) == 53
    assert round_up_to_min_batch(51, 5) == 55
    assert round_up_to_min_batch(0, 5) == 0
    assert round_up_to_min_batch(-3, 5) == 0
    assert round_up_to_min_batch(5, 5) == 5


def test_comparable_weekday_average():
    # target a Friday; history has 4 past Fridays with sold 50 + one Thursday noise
    target = date(2026, 1, 2)  # Friday
    assert target.weekday() == 4
    hist = [mklog(target - timedelta(days=7 * (i + 1)), 50) for i in range(4)]
    hist.append(mklog(target - timedelta(days=1), 999))  # Thursday noise
    res = baseline_estimated_extra(hist, {}, target, comparable_weeks=4)
    assert res.n_comparable == 4
    assert res.comparable_weekday_avg == 50
    assert res.estimated_extra == 50
    assert "last 4 Fridays" in res.reason


def test_organic_subtracts_past_confirmed():
    target = date(2026, 1, 2)
    past = target - timedelta(days=7)
    hist = [mklog(past, 50)]  # sold 50 on a past Friday
    confirmed_on = {past: 30}  # of which 30 were confirmed
    res = baseline_estimated_extra(hist, confirmed_on, target, comparable_weeks=4)
    assert res.comparable_weekday_avg == 50
    assert res.past_confirmed_avg == 30
    assert res.estimated_extra == 20  # organic


def test_no_history_low_confidence():
    res = baseline_estimated_extra([], {}, date(2026, 1, 2))
    assert res.estimated_extra == 0
    assert res.confidence == "Low"


def test_confidence_levels():
    target = date(2026, 1, 2)
    few = [mklog(target - timedelta(days=7 * (i + 1)), 10) for i in range(2)]
    many = [mklog(target - timedelta(days=7 * (i + 1)), 10) for i in range(12)]
    assert baseline_estimated_extra(few, {}, target).confidence == "Low"
    assert baseline_estimated_extra(many, {}, target).confidence == "High"


def test_srs_screen_numbers():
    # SRS screen 5 example: Confirmed 30 + Estimated extra 20 + Buffer 3 = Recommended 53
    recommended, buffer_qty = baseline_recommended(confirmed=30, estimated_extra=20, buffer_pct=0.05, min_batch=1)
    assert buffer_qty == 3  # ceil(50*0.05)
    assert recommended == 53
