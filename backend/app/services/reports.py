"""CSV + PDF export of weekly summary + per-dish table."""
from __future__ import annotations

import csv
import io
from datetime import date

from sqlalchemy.orm import Session

from ..models import Kitchen
from .results import by_dish, leftover_timeseries, summary


def summary_csv(db: Session, kitchen: Kitchen, frm: date, to: date) -> str:
    s = summary(db, kitchen, frm, to)
    dishes = by_dish(db, kitchen.id, frm, to)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["DapurPresisi weekly summary", kitchen.name])
    w.writerow(["from", s["from_date"].isoformat(), "to", s["to_date"].isoformat()])
    w.writerow([])
    w.writerow(["metric", "value"])
    for k in ["leftover_pct", "total_produced", "total_sold", "total_leftover", "waste_cost",
              "estimated_cost_avoided", "stockouts", "completeness_pct", "currency"]:
        w.writerow([k, s[k]])
    w.writerow([])
    w.writerow(["most overproduced dishes"])
    w.writerow(["menu_item", "total_leftover", "total_produced", "leftover_pct", "waste_cost"])
    for d in dishes:
        w.writerow([d["menu_item_name"], d["total_leftover"], d["total_produced"], d["leftover_pct"], d["waste_cost"]])
    return buf.getvalue()


def summary_pdf(db: Session, kitchen: Kitchen, frm: date, to: date) -> bytes:
    s = summary(db, kitchen, frm, to)
    dishes = by_dish(db, kitchen.id, frm, to)
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    y = height - 50
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, y, f"DapurPresisi — {kitchen.name}")
    y -= 24
    c.setFont("Helvetica", 11)
    c.drawString(50, y, f"Weekly summary {frm.isoformat()} .. {to.isoformat()}  (currency {s['currency']})")
    y -= 24
    rows = [
        ("Leftover %", f"{s['leftover_pct']*100:.1f}%"),
        ("Total produced", str(s["total_produced"])),
        ("Total sold", str(s["total_sold"])),
        ("Total leftover", str(s["total_leftover"])),
        ("Waste cost", f"{s['currency']} {s['waste_cost']:.0f}"),
        ("Estimated cost avoided", f"{s['currency']} {s['estimated_cost_avoided']:.0f}"),
        ("Stockouts", str(s["stockouts"])),
        ("Days with complete logs", f"{s['completeness_pct']*100:.1f}%"),
    ]
    for label, val in rows:
        c.drawString(50, y, label)
        c.drawRightString(width - 50, y, val)
        y -= 18
    y -= 10
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, y, "Most overproduced dishes")
    y -= 18
    c.setFont("Helvetica", 10)
    for d in dishes[:15]:
        c.drawString(50, y, d["menu_item_name"][:40])
        c.drawRightString(width - 50, y, f"leftover {d['total_leftover']} ({d['leftover_pct']*100:.0f}%)")
        y -= 15
    c.showPage()
    c.save()
    return buf.getvalue()
