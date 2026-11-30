"""Ingredient-level recipes and costing for menu items."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import MenuIngredient, MenuItem, User
from ..services.costing import CostingError, LineCost, line_cost

Unit = Literal["g", "kg", "ml", "l", "tsp", "tbsp", "cup", "pcs"]

router = APIRouter(prefix="/menu", tags=["menu"])


class IngredientIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    qty: float = Field(gt=0)
    unit: Unit
    prep_loss_pct: float = Field(default=0, ge=0, le=0.9)
    buy_price: float = Field(default=0, ge=0)
    buy_qty: float = Field(default=1, gt=0)
    buy_unit: Unit

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name is required")
        return v


class IngredientsPut(BaseModel):
    ingredients: list[IngredientIn] = Field(max_length=60)


class IngredientOut(IngredientIn):
    id: int
    cost_per_portion: float
    cost_share: float


class DishCosting(BaseModel):
    menu_item_id: int
    name: str
    cost_per_portion: float
    ingredients: list[IngredientOut]


class DishSummary(BaseModel):
    menu_item_id: int
    name: str
    min_batch: int
    cost_per_portion: float
    ingredient_count: int
    top_driver: str | None
    top_share: float


class KnownIngredient(BaseModel):
    name: str
    unit: Unit
    buy_price: float
    buy_qty: float
    buy_unit: Unit


class CostingOverview(BaseModel):
    dishes: list[DishSummary]
    known_ingredients: list[KnownIngredient]


def _item(db: Session, kid: int, item_id: int) -> MenuItem:
    item = db.get(MenuItem, item_id)
    if item is None or item.kitchen_id != kid:
        raise HTTPException(status_code=404, detail="Dish not found")
    return item


def _rows(db: Session, item_id: int) -> list[MenuIngredient]:
    return list(db.scalars(
        select(MenuIngredient)
        .where(MenuIngredient.menu_item_id == item_id)
        .order_by(MenuIngredient.position, MenuIngredient.id)
    ).all())


def _cost_of(r: MenuIngredient) -> LineCost | None:
    try:
        return line_cost(qty=float(r.qty), unit=r.unit, prep_loss_pct=float(r.prep_loss_pct),
                         buy_price=float(r.buy_price), buy_qty=float(r.buy_qty), buy_unit=r.buy_unit)
    except CostingError:
        return None


def _dish_out(item: MenuItem, rows: list[MenuIngredient]) -> DishCosting:
    costed = [(r, _cost_of(r)) for r in rows]
    total = sum(c.cost for _, c in costed if c is not None)
    out = []
    for r, c in costed:
        cost = c.cost if c is not None else 0.0
        out.append(IngredientOut(
            id=r.id, name=r.name, qty=float(r.qty), unit=r.unit,
            prep_loss_pct=float(r.prep_loss_pct), buy_price=float(r.buy_price),
            buy_qty=float(r.buy_qty), buy_unit=r.buy_unit,
            cost_per_portion=round(cost, 2),
            cost_share=round(cost / total, 4) if total > 0 else 0.0,
        ))
    return DishCosting(menu_item_id=item.id, name=item.name,
                       cost_per_portion=round(total, 2), ingredients=out)


# NOTE: this router must be included BEFORE menu.router so "/menu/costing" is not read as an item id.
@router.get("/costing", response_model=CostingOverview)
def costing_overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    kid = kitchen_id_of(user)
    items = list(db.scalars(
        select(MenuItem).where(MenuItem.kitchen_id == kid, MenuItem.active.is_(True)).order_by(MenuItem.name)
    ).all())
    by_item: dict[int, list[MenuIngredient]] = {i.id: [] for i in items}
    if items:
        for r in db.scalars(
            select(MenuIngredient)
            .where(MenuIngredient.menu_item_id.in_(list(by_item)))
            .order_by(MenuIngredient.position, MenuIngredient.id)
        ).all():
            by_item[r.menu_item_id].append(r)

    dishes: list[DishSummary] = []
    known: dict[str, KnownIngredient] = {}
    for it in items:
        rows = by_item[it.id]
        costed = [(r, _cost_of(r)) for r in rows]
        total = sum(c.cost for _, c in costed if c is not None)
        top = max(((r, c) for r, c in costed if c is not None), key=lambda rc: rc[1].cost, default=None)
        dishes.append(DishSummary(
            menu_item_id=it.id, name=it.name, min_batch=it.min_batch,
            cost_per_portion=float(it.cost_per_portion or 0), ingredient_count=len(rows),
            top_driver=top[0].name if top and total > 0 else None,
            top_share=round(top[1].cost / total, 4) if top and total > 0 else 0.0,
        ))
        for r in rows:
            known[r.name.strip().lower()] = KnownIngredient(
                name=r.name, unit=r.unit, buy_price=float(r.buy_price),
                buy_qty=float(r.buy_qty), buy_unit=r.buy_unit)
    return CostingOverview(dishes=dishes, known_ingredients=sorted(known.values(), key=lambda k: k.name.lower()))


@router.get("/{item_id}/ingredients", response_model=DishCosting)
def get_ingredients(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _item(db, kitchen_id_of(user), item_id)
    return _dish_out(item, _rows(db, item.id))


@router.put("/{item_id}/ingredients", response_model=DishCosting)
def replace_ingredients(item_id: int, req: IngredientsPut,
                        user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _item(db, kitchen_id_of(user), item_id)
    new_rows: list[MenuIngredient] = []
    total = 0.0
    for pos, ing in enumerate(req.ingredients):
        try:
            c = line_cost(qty=ing.qty, unit=ing.unit, prep_loss_pct=ing.prep_loss_pct,
                          buy_price=ing.buy_price, buy_qty=ing.buy_qty, buy_unit=ing.buy_unit)
        except CostingError as exc:
            raise HTTPException(status_code=422, detail=f"{ing.name}: {exc}") from exc
        total += c.cost
        new_rows.append(MenuIngredient(
            menu_item_id=item.id, position=pos, name=ing.name, qty=ing.qty, unit=ing.unit,
            prep_loss_pct=ing.prep_loss_pct, buy_price=ing.buy_price, buy_qty=ing.buy_qty, buy_unit=ing.buy_unit))

    db.execute(delete(MenuIngredient).where(MenuIngredient.menu_item_id == item.id))
    db.add_all(new_rows)
    if new_rows:  # keep Plan/Results working: they read cost_per_portion and recipe
        item.cost_per_portion = round(total, 2)
        item.recipe = "; ".join(f"{r.qty:g} {r.unit} {r.name}" for r in new_rows)
    db.commit()
    return _dish_out(item, _rows(db, item.id))