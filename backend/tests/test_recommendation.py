from datetime import date, timedelta

from app.ml.recommendation import recommend_for_item
from app.models import ConfirmedOrder, DailyLog, MenuItem


def seed_history(db, kitchen, item, n_weeks=6, sold=50, weekday=4, start=None):
    start = start or date(2026, 1, 2)
    # align start to desired weekday
    while start.weekday() != weekday:
        start += timedelta(days=1)
    for i in range(n_weeks):
        d = start + timedelta(days=7 * i)
        db.add(DailyLog(kitchen_id=kitchen.id, menu_item_id=item.id, date=d, produced=sold, sold=sold, leftover=0))
    db.flush()
    return start + timedelta(days=7 * n_weeks)  # next same weekday


def test_baseline_recommendation(db, kitchen):
    item = MenuItem(kitchen_id=kitchen.id, name="Chicken Rice", cost_per_portion=12000, min_batch=1)
    db.add(item); db.flush()
    target = seed_history(db, kitchen, item, n_weeks=4, sold=50, weekday=4)  # a Friday target
    assert target.weekday() == 4
    rec = recommend_for_item(db, kitchen, item, target, dish_id=0)
    assert rec.engine == "baseline"
    assert rec.estimated_extra == 50
    # confirmed 0 + extra 50 + buffer(ceil(50*0.10)=5) = 55
    assert rec.recommended == 55
    assert rec.buffer_qty == 5
    assert rec.confidence == "Medium"


def test_confirmed_added_and_buffer(db, kitchen):
    item = MenuItem(kitchen_id=kitchen.id, name="Chicken Rice", cost_per_portion=12000, min_batch=1)
    db.add(item); db.flush()
    target = seed_history(db, kitchen, item, n_weeks=4, sold=20, weekday=4)
    db.add(ConfirmedOrder(kitchen_id=kitchen.id, menu_item_id=item.id, date=target, qty=30)); db.flush()
    rec = recommend_for_item(db, kitchen, item, target, dish_id=0)
    assert rec.confirmed_orders == 30
    # organic estimated extra = 20 (past sold 20, no past confirmed); total core = 30+20=50; buffer=5; recommended=55
    assert rec.estimated_extra == 20
    assert rec.recommended == 55


def test_min_batch_rounding(db, kitchen):
    item = MenuItem(kitchen_id=kitchen.id, name="Nasi Goreng", cost_per_portion=10000, min_batch=5)
    db.add(item); db.flush()
    target = seed_history(db, kitchen, item, n_weeks=4, sold=7, weekday=4)
    rec = recommend_for_item(db, kitchen, item, target, dish_id=0)
    assert rec.recommended % 5 == 0
    assert rec.recommended >= 5


def test_no_history_recommends_zero(db, kitchen):
    item = MenuItem(kitchen_id=kitchen.id, name="New Dish", cost_per_portion=10000, min_batch=1)
    db.add(item); db.flush()
    rec = recommend_for_item(db, kitchen, item, date(2026, 3, 6), dish_id=0)
    assert rec.recommended == 0
    assert rec.confidence == "Low"
    assert rec.engine == "baseline"
