"""SQLAlchemy models — DapurPresisi data model (SRS 'Data to store')."""
from __future__ import annotations

from datetime import date as date_t
from datetime import datetime, time, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

ROLES = ("owner", "kitchen_lead", "admin")
OVERRIDE_REASONS = ("event", "rain", "promo", "other")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Kitchen(Base):
    __tablename__ = "kitchens"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    buffer_pct: Mapped[float] = mapped_column(Numeric(5, 4), default=0.10)
    operating_days: Mapped[str] = mapped_column(String(50), default="0,1,2,3,4,5")  # Mon=0..Sun=6
    currency: Mapped[str] = mapped_column(String(8), default="Rp")
    app_start_date: Mapped[date_t | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    menu_items: Mapped[list[MenuItem]] = relationship(back_populates="kitchen")
    members: Mapped[list[User]] = relationship(back_populates="kitchen", foreign_keys="User.kitchen_id")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int | None] = mapped_column(ForeignKey("kitchens.id"), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(200), default="")
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(32), default="admin")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    kitchen: Mapped[Kitchen | None] = relationship(back_populates="members", foreign_keys=[kitchen_id])

    __table_args__ = (
        UniqueConstraint("kitchen_id", "email", name="uq_user_kitchen_email"),
        UniqueConstraint("kitchen_id", "phone", name="uq_user_kitchen_phone"),
    )


class MenuItem(Base):
    __tablename__ = "menu_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int] = mapped_column(ForeignKey("kitchens.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    recipe: Mapped[str] = mapped_column(Text, default="")  # summary text; real rows live in menu_ingredients
    cost_per_portion: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    min_batch: Mapped[int] = mapped_column(Integer, default=1)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    track_trends: Mapped[bool] = mapped_column(Boolean, default=False)
    trend_keyword: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    kitchen: Mapped[Kitchen] = relationship(back_populates="menu_items")


class MenuIngredient(Base):
    """One ingredient line of a dish: amount per portion plus how it is bought."""

    __tablename__ = "menu_ingredients"

    id: Mapped[int] = mapped_column(primary_key=True)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    name: Mapped[str] = mapped_column(String(200))
    qty: Mapped[float] = mapped_column(Numeric(12, 3), default=0)            # per portion, in `unit`
    unit: Mapped[str] = mapped_column(String(8), default="g")
    prep_loss_pct: Mapped[float] = mapped_column(Numeric(5, 4), default=0)   # trim/peel loss, 0..0.9
    buy_price: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    buy_qty: Mapped[float] = mapped_column(Numeric(12, 3), default=1)
    buy_unit: Mapped[str] = mapped_column(String(8), default="kg")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ConfirmedOrder(Base):
    __tablename__ = "confirmed_orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int] = mapped_column(ForeignKey("kitchens.id"), index=True)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"), index=True)
    date: Mapped[date_t] = mapped_column(Date, index=True)
    qty: Mapped[int] = mapped_column(Integer, default=0)
    customer: Mapped[str | None] = mapped_column(String(200), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DailyLog(Base):
    __tablename__ = "daily_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int] = mapped_column(ForeignKey("kitchens.id"), index=True)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"), index=True)
    date: Mapped[date_t] = mapped_column(Date, index=True)
    produced: Mapped[int] = mapped_column(Integer, default=0)
    sold: Mapped[int] = mapped_column(Integer, default=0)
    leftover: Mapped[int] = mapped_column(Integer, default=0)
    sold_out_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    sold_out_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (UniqueConstraint("kitchen_id", "menu_item_id", "date", name="uq_log_kitchen_item_date"),)


class Recommendation(Base):
    __tablename__ = "recommendations"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int] = mapped_column(ForeignKey("kitchens.id"), index=True)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"), index=True)
    date: Mapped[date_t] = mapped_column(Date, index=True)
    suggested_qty: Mapped[int] = mapped_column(Integer, default=0)
    confidence: Mapped[str] = mapped_column(String(16), default="Low")
    reason: Mapped[str] = mapped_column(Text, default="")
    engine: Mapped[str] = mapped_column(String(16), default="baseline")
    confirmed_qty: Mapped[int] = mapped_column(Integer, default=0)
    estimated_extra: Mapped[float] = mapped_column(Numeric(12, 3), default=0)
    buffer_qty: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    overrides: Mapped[list[Override]] = relationship(back_populates="recommendation")

    __table_args__ = (UniqueConstraint("kitchen_id", "menu_item_id", "date", name="uq_rec_kitchen_item_date"),)


class Override(Base):
    __tablename__ = "overrides"

    id: Mapped[int] = mapped_column(primary_key=True)
    recommendation_id: Mapped[int] = mapped_column(ForeignKey("recommendations.id"), index=True)
    final_qty: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(32), default="other")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    recommendation: Mapped[Recommendation] = relationship(back_populates="overrides")


class PlanApproval(Base):
    """A kitchen approved the plan for a given production date."""

    __tablename__ = "plan_approvals"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int] = mapped_column(ForeignKey("kitchens.id"), index=True)
    date: Mapped[date_t] = mapped_column(Date, index=True)
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    approved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (UniqueConstraint("kitchen_id", "date", name="uq_plan_approval_kitchen_date"),)


class TrendSignal(Base):
    __tablename__ = "trend_signals"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int] = mapped_column(ForeignKey("kitchens.id"), index=True)
    menu_item_id: Mapped[int | None] = mapped_column(ForeignKey("menu_items.id"), nullable=True, index=True)
    source: Mapped[str] = mapped_column(String(32), index=True)  # google_trends | mastodon | reddit | ...
    keyword: Mapped[str] = mapped_column(String(200))
    date: Mapped[date_t] = mapped_column(Date, index=True)
    value: Mapped[float] = mapped_column(Numeric(14, 4), default=0)  # raw signal
    velocity: Mapped[float] = mapped_column(Numeric(14, 4), default=1.0)  # value / trailing mean
    raw: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (
        UniqueConstraint("kitchen_id", "menu_item_id", "source", "keyword", "date", name="uq_trend"),
    )


class ModelVersion(Base):
    __tablename__ = "model_versions"

    id: Mapped[int] = mapped_column(primary_key=True)
    kitchen_id: Mapped[int] = mapped_column(ForeignKey("kitchens.id"), index=True)
    name: Mapped[str] = mapped_column(String(100), default="demand")
    version: Mapped[int] = mapped_column(Integer, default=1)
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    artifact_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=False)