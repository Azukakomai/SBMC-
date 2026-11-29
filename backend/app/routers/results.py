"""Results / report router (SRS screen 7)."""
from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse, Response
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, kitchen_id_of
from ..models import Kitchen, User
from ..services import reports, results

router = APIRouter(prefix="/results", tags=["results"])


def _range(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    to = date_to or date.today()
    frm = date_from or (to - timedelta(days=6))
    return frm, to


@router.get("/summary")
def get_summary(user: User = Depends(get_current_user), db: Session = Depends(get_db),
                date_from: date | None = None, date_to: date | None = None):
    frm, to = _range(date_from, date_to)
    kitchen = db.get(Kitchen, kitchen_id_of(user))
    return results.summary(db, kitchen, frm, to)


@router.get("/leftover-timeseries")
def get_timeseries(user: User = Depends(get_current_user), db: Session = Depends(get_db),
                   date_from: date | None = None, date_to: date | None = None):
    frm, to = _range(date_from, date_to)
    return results.leftover_timeseries(db, kitchen_id_of(user), frm, to)


@router.get("/by-dish")
def get_by_dish(user: User = Depends(get_current_user), db: Session = Depends(get_db),
                date_from: date | None = None, date_to: date | None = None):
    frm, to = _range(date_from, date_to)
    return results.by_dish(db, kitchen_id_of(user), frm, to)


@router.get("/export.csv", response_class=PlainTextResponse)
def export_csv(user: User = Depends(get_current_user), db: Session = Depends(get_db),
               date_from: date | None = None, date_to: date | None = None):
    frm, to = _range(date_from, date_to)
    kitchen = db.get(Kitchen, kitchen_id_of(user))
    body = reports.summary_csv(db, kitchen, frm, to)
    return PlainTextResponse(content=body, media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=dapurpresisi_weekly.csv"})


@router.get("/export.pdf")
def export_pdf(user: User = Depends(get_current_user), db: Session = Depends(get_db),
               date_from: date | None = None, date_to: date | None = None):
    frm, to = _range(date_from, date_to)
    kitchen = db.get(Kitchen, kitchen_id_of(user))
    body = reports.summary_pdf(db, kitchen, frm, to)
    return Response(content=body, media_type="application/pdf",
                    headers={"Content-Disposition": "attachment; filename=dapurpresisi_weekly.pdf"})
