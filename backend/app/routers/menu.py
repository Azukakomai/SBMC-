"""Menu setup router (SRS screen 3)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import MenuItem, User
from ..schemas import MenuItemCreate, MenuItemOut, MenuItemUpdate

router = APIRouter(prefix="/menu", tags=["menu"])


@router.get("", response_model=list[MenuItemOut])
def list_menu(user: User = Depends(get_current_user), db: Session = Depends(get_db), include_inactive: bool = False):
    q = select(MenuItem).where(MenuItem.kitchen_id == kitchen_id_of(user)).order_by(MenuItem.name)
    if not include_inactive:
        q = q.where(MenuItem.active.is_(True))
    return list(db.scalars(q).all())


@router.post("", response_model=MenuItemOut, status_code=201)
def add_dish(req: MenuItemCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = MenuItem(kitchen_id=kitchen_id_of(user), name=req.name.strip(), recipe=req.recipe,
                    cost_per_portion=req.cost_per_portion, min_batch=req.min_batch,
                    track_trends=req.track_trends, trend_keyword=req.trend_keyword)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def _get(db: Session, kid: int, item_id: int) -> MenuItem:
    item = db.get(MenuItem, item_id)
    if item is None or item.kitchen_id != kid:
        raise HTTPException(status_code=404, detail="Dish not found")
    return item


@router.get("/{item_id}", response_model=MenuItemOut)
def get_dish(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _get(db, kitchen_id_of(user), item_id)


@router.patch("/{item_id}", response_model=MenuItemOut)
def edit_dish(item_id: int, req: MenuItemUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _get(db, kitchen_id_of(user), item_id)
    for k, v in req.model_dump(exclude_unset=True).items():
        setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}", status_code=204)
def remove_dish(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _get(db, kitchen_id_of(user), item_id)
    item.active = False  # soft delete
    db.commit()
