import pytest

from app.services.costing import CostingError, line_cost


def test_mass_cost():
    c = line_cost(qty=150, unit="g", prep_loss_pct=0, buy_price=15000, buy_qty=1, buy_unit="kg")
    assert round(c.cost, 2) == 2250.00
    assert c.dimension == "mass"


def test_trim_loss_raises_amount_to_buy():
    c = line_cost(qty=150, unit="g", prep_loss_pct=0.2, buy_price=15000, buy_qty=1, buy_unit="kg")
    assert round(c.raw_base, 2) == 187.5
    assert round(c.cost, 2) == 2812.50


def test_count_pack():
    c = line_cost(qty=1, unit="pcs", prep_loss_pct=0, buy_price=30000, buy_qty=30, buy_unit="pcs")
    assert round(c.cost, 2) == 1000.00


def test_spoon_to_litre():
    c = line_cost(qty=1, unit="tbsp", prep_loss_pct=0, buy_price=20000, buy_qty=1, buy_unit="l")
    assert round(c.cost, 2) == 300.00


def test_unit_mismatch_rejected():
    with pytest.raises(CostingError):
        line_cost(qty=100, unit="ml", prep_loss_pct=0, buy_price=1000, buy_qty=1, buy_unit="kg")