"""CSV import router."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import User
from ..schemas import ImportResult
from ..services import imports as svc

router = APIRouter(prefix="/imports", tags=["imports"])


async def _read(file: UploadFile) -> str:
    raw = await file.read()
    for enc in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    raise HTTPException(status_code=400, detail="Could not decode CSV (need UTF-8)")


@router.post("/menu", response_model=ImportResult)
async def import_menu(user: User = Depends(get_current_user), db: Session = Depends(get_db), file: UploadFile = File(...)):
    return svc.import_menu_csv(db, kitchen_id_of(user), await _read(file))


@router.post("/daily-logs", response_model=ImportResult)
async def import_daily_logs(user: User = Depends(get_current_user), db: Session = Depends(get_db), file: UploadFile = File(...)):
    return svc.import_daily_logs_csv(db, kitchen_id_of(user), await _read(file))


@router.post("/orders", response_model=ImportResult)
async def import_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db), file: UploadFile = File(...)):
    return svc.import_orders_csv(db, kitchen_id_of(user), await _read(file))
