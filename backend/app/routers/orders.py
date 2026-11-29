"""Confirmed orders router (SRS screen 4)."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import ConfirmedOrder, MenuItem, User
from ..schemas import OrderCreate, OrderOut, OrderTotal

router = APIRouter(prefix="/orders", tags=["orders"])


def _check_item(db: Session, kid: int, item_id: int) -> MenuItem:
    item = db.get(MenuItem, item_id)
    if item is None or item.kitchen_id != kid:
        raise HTTPException(status_code=404, detail="Dish not found")
    return item


@router.post("", response_model=OrderOut, status_code=201)
def add_order(req: OrderCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    kid = kitchen_id_of(user)
    _check_item(db, kid, req.menu_item_id)
    o = ConfirmedOrder(kitchen_id=kid, menu_item_id=req.menu_item_id, date=req.date, qty=req.qty,
                       customer=req.customer, note=req.note)
    db.add(o)
    db.commit()
    db.refresh(o)
    return o


@router.get("", response_model=list[OrderOut])
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db), date: date | None = None):
    q = select(ConfirmedOrder).where(ConfirmedOrder.kitchen_id == kitchen_id_of(user)).order_by(ConfirmedOrder.date)
    if date is not None:
        q = q.where(ConfirmedOrder.date == date)
    return list(db.scalars(q).all())


@router.get("/totals", response_model=list[OrderTotal])
def order_totals(user: User = Depends(get_current_user), db: Session = Depends(get_db), date: date | None = None):
    kid = kitchen_id_of(user)
    q = select(ConfirmedOrder).where(ConfirmedOrder.kitchen_id == kid)
    if date is not None:
        q = q.where(ConfirmedOrder.date == date)
    orders = list(db.scalars(q).all())
    agg: dict[int, int] = {}
    for o in orders:
        agg[o.menu_item_id] = agg.get(o.menu_item_id, 0) + int(o.qty)
    items = {m.id: m.name for m in db.scalars(select(MenuItem).where(MenuItem.kitchen_id == kid)).all()}
    return [OrderTotal(menu_item_id=mid, menu_item_name=items.get(mid, f"item {mid}"), total_qty=qty)
            for mid, qty in sorted(agg.items())]


@router.delete("/{order_id}", status_code=204)
def delete_order(order_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    o = db.get(ConfirmedOrder, order_id)
    if o is None or o.kitchen_id != kitchen_id_of(user):
        raise HTTPException(status_code=404, detail="Order not found")
    db.delete(o)
    db.commit()
