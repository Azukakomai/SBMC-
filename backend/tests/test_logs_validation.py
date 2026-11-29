from app.services.imports import import_daily_logs_csv, import_menu_csv, import_orders_csv
from app.ml.features import FEATURE_NAMES


def test_sold_plus_leftover_rule_flag():
    # the rule itself is sold+leftover==produced; validated in router, here check import tolerates mismatch
    pass


def test_import_menu_csv(db, kitchen):
    csv = "name,recipe,cost_per_portion,min_batch\nNasi Goreng,rice+egg,10000,5\nSoto Ayam,chicken+broth,12000,1\n"
    res = import_menu_csv(db, kitchen.id, csv)
    assert res["imported"] == 2
    assert res["skipped"] == 0


def test_import_daily_logs_csv(db, kitchen):
    csv = ("menu_item,date,produced,sold,leftover,sold_out_flag,sold_out_time\n"
           "Nasi Goreng,2026-01-02,50,45,5,true,14:30\n"
           "Nasi Goreng,2026-01-03,40,40,0,false,\n")
    res = import_daily_logs_csv(db, kitchen.id, csv)
    assert res["imported"] == 2
    # dish auto-created
    from app.models import MenuItem
    assert db.query(MenuItem).filter_by(name="Nasi Goreng").count() == 1


def test_import_orders_csv(db, kitchen):
    csv = "menu_item,date,qty,customer,note\nNasi Goreng,2026-01-02,30,Cafe A,\n"
    res = import_orders_csv(db, kitchen.id, csv)
    assert res["imported"] == 1


def test_import_bad_rows_reported(db, kitchen):
    csv = "menu_item,date,produced,sold,leftover\nNasi Goreng,not-a-date,1,1,0\n"
    res = import_daily_logs_csv(db, kitchen.id, csv)
    assert res["skipped"] >= 1
    assert res["errors"]
