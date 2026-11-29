"""CSV import (SRS setup step 3 + screen 8)."""
from __future__ import annotations

import csv
import io
from datetime import date, datetime, time

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import ConfirmedOrder, DailyLog, MenuItem


def _parse_date(s: str) -> date:
    s = s.strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return date.fromisoformat(s)


def _parse_time(s: str | None) -> time | None:
    if not s or not s.strip():
        return None
    s = s.strip()
    for fmt in ("%H:%M", "%H:%M:%S"):
        try:
            return datetime.strptime(s, fmt).time()
        except ValueError:
            continue
    return None


def _truthy(s: str | None) -> bool:
    return (s or "").strip().lower() in ("1", "true", "yes", "y", "sold_out", "soldout")


def _num(s: str | None, default=0):
    try:
        return float((s or "").strip()) if (s or "").strip() != "" else default
    except ValueError:
        return default


def _find_item(db: Session, kitchen_id: int, name: str) -> MenuItem | None:
    return db.scalar(select(MenuItem).where(MenuItem.kitchen_id == kitchen_id, MenuItem.name.ilike(name.strip())))


def import_menu_csv(db: Session, kitchen_id: int, content: str) -> dict:
    reader = csv.DictReader(io.StringIO(content))
    imported = skipped = 0
    errors: list[str] = []
    for i, row in enumerate(reader, start=2):
        try:
            name = (row.get("name") or row.get("menu_item") or "").strip()
            if not name:
                skipped += 1
                continue
            recipe = row.get("recipe") or row.get("ingredients") or ""
            cost = _num(row.get("cost_per_portion") or row.get("cost"))
            min_batch = int(_num(row.get("min_batch") or row.get("minimum_batch"), 1) or 1)
            existing = _find_item(db, kitchen_id, name)
            if existing:
                existing.recipe = recipe or existing.recipe
                existing.cost_per_portion = cost
                existing.min_batch = max(1, min_batch)
            else:
                db.add(MenuItem(kitchen_id=kitchen_id, name=name, recipe=recipe, cost_per_portion=cost, min_batch=max(1, min_batch)))
            imported += 1
        except Exception as e:
            skipped += 1
            errors.append(f"row {i}: {e}")
    db.commit()
    return {"imported": imported, "skipped": skipped, "errors": errors}


def import_daily_logs_csv(db: Session, kitchen_id: int, content: str) -> dict:
    reader = csv.DictReader(io.StringIO(content))
    imported = skipped = 0
    errors: list[str] = []
    for i, row in enumerate(reader, start=2):
        try:
            name = (row.get("menu_item") or row.get("name") or "").strip()
            item = _find_item(db, kitchen_id, name)
            if item is None:
                # auto-create dish to allow importing from zero
                item = MenuItem(kitchen_id=kitchen_id, name=name or f"item {i}")
                db.add(item)
                db.flush()
            d = _parse_date(row.get("date") or row.get("day") or "")
            produced = int(_num(row.get("produced")))
            sold = int(_num(row.get("sold")))
            leftover = int(_num(row.get("leftover") or row.get("waste")))
            sold_out = _truthy(row.get("sold_out_flag") or row.get("sold_out") or row.get("soldout"))
            sold_out_time = _parse_time(row.get("sold_out_time") or row.get("soldout_time"))
            existing = db.scalar(select(DailyLog).where(
                DailyLog.kitchen_id == kitchen_id, DailyLog.menu_item_id == item.id, DailyLog.date == d))
            if existing:
                existing.produced, existing.sold, existing.leftover = produced, sold, leftover
                existing.sold_out_flag, existing.sold_out_time = sold_out, sold_out_time
            else:
                db.add(DailyLog(kitchen_id=kitchen_id, menu_item_id=item.id, date=d, produced=produced,
                                sold=sold, leftover=leftover, sold_out_flag=sold_out, sold_out_time=sold_out_time))
            imported += 1
        except Exception as e:
            skipped += 1
            errors.append(f"row {i}: {e}")
    db.commit()
    return {"imported": imported, "skipped": skipped, "errors": errors}


def import_orders_csv(db: Session, kitchen_id: int, content: str) -> dict:
    reader = csv.DictReader(io.StringIO(content))
    imported = skipped = 0
    errors: list[str] = []
    for i, row in enumerate(reader, start=2):
        try:
            name = (row.get("menu_item") or row.get("name") or "").strip()
            item = _find_item(db, kitchen_id, name)
            if item is None:
                item = MenuItem(kitchen_id=kitchen_id, name=name or f"item {i}")
                db.add(item)
                db.flush()
            d = _parse_date(row.get("date") or row.get("day") or "")
            qty = int(_num(row.get("qty") or row.get("quantity")))
            db.add(ConfirmedOrder(kitchen_id=kitchen_id, menu_item_id=item.id, date=d, qty=qty,
                                  customer=row.get("customer") or None, note=row.get("note") or None))
            imported += 1
        except Exception as e:
            skipped += 1
            errors.append(f"row {i}: {e}")
    db.commit()
    return {"imported": imported, "skipped": skipped, "errors": errors}
