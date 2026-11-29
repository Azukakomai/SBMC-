"""ML engine router."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import Kitchen, User
from ..ml.registry import ml_status, train_kitchen_model
from ..schemas import MLStatus

router = APIRouter(prefix="/ml", tags=["ml"])


@router.post("/train", response_model=MLStatus)
def train(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    kid = kitchen_id_of(user)
    kitchen = db.get(Kitchen, kid)
    train_kitchen_model(db, kid, kitchen.operating_days or "0,1,2,3,4,5")
    return MLStatus(**ml_status(db, kid))


@router.get("/status", response_model=MLStatus)
def status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return MLStatus(**ml_status(db, kitchen_id_of(user)))


@router.get("/metrics")
def metrics(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return ml_status(db, kitchen_id_of(user)).get("metrics") or {}
