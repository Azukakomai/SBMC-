"""Unit conversion and ingredient costing. Mirrored in demo/src/lib/ingredients.ts."""
from __future__ import annotations

from dataclasses import dataclass

# unit -> (dimension, factor to base unit: g / ml / pcs)
UNITS: dict[str, tuple[str, float]] = {
    "g": ("mass", 1.0),
    "kg": ("mass", 1000.0),
    "ml": ("volume", 1.0),
    "l": ("volume", 1000.0),
    "tsp": ("volume", 5.0),
    "tbsp": ("volume", 15.0),
    "cup": ("volume", 240.0),
    "pcs": ("count", 1.0),
}


class CostingError(ValueError):
    pass


@dataclass(frozen=True)
class LineCost:
    cost: float       # cost of one portion's worth of this ingredient
    raw_base: float   # amount to buy per portion, in base units, including trim loss
    dimension: str


def _unit(unit: str) -> tuple[str, float]:
    try:
        return UNITS[unit]
    except KeyError as exc:
        raise CostingError(f"unknown unit '{unit}'") from exc


def line_cost(*, qty: float, unit: str, prep_loss_pct: float,
              buy_price: float, buy_qty: float, buy_unit: str) -> LineCost:
    use_dim, use_factor = _unit(unit)
    buy_dim, buy_factor = _unit(buy_unit)
    if use_dim != buy_dim:
        raise CostingError(f"used in {unit} but bought in {buy_unit}; pick matching units")
    if qty <= 0:
        raise CostingError("amount must be above zero")
    if buy_qty <= 0:
        raise CostingError("purchase size must be above zero")
    if buy_price < 0:
        raise CostingError("price cannot be negative")
    if not 0 <= prep_loss_pct <= 0.9:
        raise CostingError("trim loss must be between 0 and 90%")

    raw_base = qty * use_factor / (1 - prep_loss_pct)
    cost = raw_base / (buy_qty * buy_factor) * buy_price
    return LineCost(cost=cost, raw_base=raw_base, dimension=use_dim)