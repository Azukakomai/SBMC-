"""Kitchen settings router."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import Kitchen, User
from ..schemas import KitchenOut, KitchenUpdate

router = APIRouter(prefix="/kitchen", tags=["kitchen"])


@router.get("", response_model=KitchenOut)
def get_kitchen(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    k = db.get(Kitchen, kitchen_id_of(user))
    if k is None:
        raise HTTPException(status_code=404, detail="Kitchen not found")
    return k


@router.patch("", response_model=KitchenOut)
def update_kitchen(update: KitchenUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    k = db.get(Kitchen, kitchen_id_of(user))
    if k is None:
        raise HTTPException(status_code=404, detail="Kitchen not found")
    if user.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Only owner/admin can change settings")
    data = update.model_dump(exclude_unset=True)
    if "operating_days" in data and data["operating_days"] is not None:
        # validate CSV of 0-6
        try:
            days = [int(x) for x in data["operating_days"].split(",") if x.strip() != ""]
            if any(d < 0 or d > 6 for d in days):
                raise ValueError
            data["operating_days"] = ",".join(str(d) for d in sorted(set(days)))
        except ValueError:
            raise HTTPException(status_code=400, detail="operating_days must be comma-separated 0-6 (Mon=0..Sun=6)")
    for key, value in data.items():
        setattr(k, key, value)
    db.commit()
    db.refresh(k)
    return k
