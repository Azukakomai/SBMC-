"""Model registry: train, backtest, persist, activate, serve.

Activation rule (SRS + transparency): ML is used in production ONLY if it beats the baseline
out-of-sample. Otherwise recommendations stay on the rule baseline.
"""
from __future__ import annotations

import os
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import ConfirmedOrder, DailyLog, MenuItem, ModelVersion
from .evaluate import ml_beats_baseline, rolling_origin_backtest
from .features import build_training_set
from .model import DemandModel, model_factory, sklearn_available

settings = get_settings()


def _velocity_lookup_factory(db: Session, kitchen_id: int):
    from ..trends.service import TrendService

    svc = TrendService(db)

    def lookup(menu_item_id: int, day: date):
        return svc.velocity_for(kitchen_id, menu_item_id, day)

    return lookup


def _operating_days(kitchen_operating_days: str) -> set[int]:
    try:
        return {int(x) for x in kitchen_operating_days.split(",") if x.strip() != ""}
    except ValueError:
        return {0, 1, 2, 3, 4, 5}


def train_kitchen_model(db: Session, kitchen_id: int, operating_days: str = "0,1,2,3,4,5") -> ModelVersion | None:
    logs = list(db.scalars(select(DailyLog).where(DailyLog.kitchen_id == kitchen_id)).all())
    orders = list(db.scalars(select(ConfirmedOrder).where(ConfirmedOrder.kitchen_id == kitchen_id)).all())
    items = list(db.scalars(select(MenuItem).where(MenuItem.kitchen_id == kitchen_id)).all())
    dish_ids = {m.id: i for i, m in enumerate(sorted(items, key=lambda m: m.id))}
    op_days = _operating_days(operating_days)

    velocity_lookup = _velocity_lookup_factory(db, kitchen_id)

    X, y, dates, item_ids = build_training_set(
        logs=logs,
        orders=orders,
        operating_days=op_days,
        dish_ids=dish_ids,
        velocity_lookup=velocity_lookup,
        min_prior_days=1,
    )

    n_samples = int(len(y))
    if n_samples < settings.min_train_samples or not sklearn_available():
        # not enough data OR scikit-learn unavailable — deactivate ML, keep baseline
        _deactivate_all(db, kitchen_id)
        return None

    try:
        # rolling-origin backtest
        bt = rolling_origin_backtest(
            X=X, y=y, dates=dates, items=item_ids,
            logs=logs, orders=orders, operating_days=op_days, dish_ids=dish_ids,
            model_factory=model_factory, backtest_days=settings.backtest_days,
            comparable_weeks=settings.comparable_weeks, velocity_lookup=velocity_lookup,
        )
        # fit final model on ALL data
        model = DemandModel().fit(X, y)
    except Exception:
        # any ML failure -> deactivate, keep transparent baseline
        _deactivate_all(db, kitchen_id)
        return None

    os.makedirs(settings.model_dir, exist_ok=True)
    version = _next_version(db, kitchen_id)
    artifact = os.path.join(settings.model_dir, f"kitchen_{kitchen_id}_v{version}.joblib")
    model.save(artifact)

    beats = ml_beats_baseline(bt, settings.ml_min_improvement)
    metrics = {
        "n_samples": n_samples,
        "backtest": bt,
        "ml_beats_baseline": bool(beats),
        "min_improvement": settings.ml_min_improvement,
        "activation_rule": "ML used only if WAPE_ml < WAPE_baseline * (1 - min_improvement)",
    }

    _deactivate_all(db, kitchen_id)
    mv = ModelVersion(
        kitchen_id=kitchen_id, name="demand", version=version,
        metrics=metrics, artifact_path=artifact, active=bool(beats),
    )
    db.add(mv)
    db.commit()
    db.refresh(mv)
    return mv


def _next_version(db: Session, kitchen_id: int) -> int:
    cur = db.scalar(select(ModelVersion.version).where(ModelVersion.kitchen_id == kitchen_id).order_by(ModelVersion.version.desc()).limit(1))
    return int(cur or 0) + 1


def _deactivate_all(db: Session, kitchen_id: int) -> None:
    for mv in db.scalars(select(ModelVersion).where(ModelVersion.kitchen_id == kitchen_id, ModelVersion.active.is_(True))).all():
        mv.active = False
    db.commit()


def active_model(db: Session, kitchen_id: int) -> tuple[DemandModel, ModelVersion] | None:
    mv = db.scalar(
        select(ModelVersion).where(ModelVersion.kitchen_id == kitchen_id, ModelVersion.active.is_(True))
        .order_by(ModelVersion.version.desc()).limit(1)
    )
    if mv is None or not mv.artifact_path or not os.path.exists(mv.artifact_path):
        return None
    try:
        return DemandModel.load(mv.artifact_path), mv
    except Exception:
        return None


def ml_status(db: Session, kitchen_id: int) -> dict:
    mv = db.scalar(
        select(ModelVersion).where(ModelVersion.kitchen_id == kitchen_id)
        .order_by(ModelVersion.version.desc()).limit(1)
    )
    active = active_model(db, kitchen_id) is not None
    n_samples = 0
    if mv and mv.metrics:
        n_samples = mv.metrics.get("n_samples", 0)
    return {
        "kitchen_id": kitchen_id,
        "active": active,
        "engine_in_use": "ml" if active else "baseline",
        "version": mv.version if mv else None,
        "trained_at": mv.trained_at.isoformat() if mv else None,
        "n_samples": n_samples,
        "metrics": mv.metrics if mv else None,
    }
