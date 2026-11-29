"""Pydantic v2 request/response schemas."""
from __future__ import annotations

from datetime import date as DateT
from datetime import time as TimeT

from pydantic import BaseModel, ConfigDict, Field, model_validator

# ---------- Auth / kitchen ----------

class RegisterRequest(BaseModel):
    kitchen_name: str = Field(min_length=1, max_length=200)
    name: str = Field(default="", max_length=200)
    email: str | None = None
    phone: str | None = None
    password: str = Field(min_length=6, max_length=128)

    @model_validator(mode="after")
    def need_identifier(self):
        if not self.email and not self.phone:
            raise ValueError("email or phone is required")
        return self


class LoginRequest(BaseModel):
    kitchen_name: str | None = None
    email: str | None = None
    phone: str | None = None
    password: str

    @model_validator(mode="after")
    def need_identifier(self):
        if not self.email and not self.phone:
            raise ValueError("email or phone is required")
        return self


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: int
    kitchen_id: int | None
    role: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    kitchen_id: int | None
    email: str | None
    phone: str | None
    name: str
    role: str


class KitchenOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    buffer_pct: float
    operating_days: str
    currency: str
    app_start_date: DateT | None


class KitchenUpdate(BaseModel):
    name: str | None = None
    buffer_pct: float | None = Field(default=None, ge=0, le=1)
    operating_days: str | None = None
    currency: str | None = None
    app_start_date: DateT | None = None


class StaffCreate(BaseModel):
    name: str = ""
    email: str | None = None
    phone: str | None = None
    password: str = Field(min_length=6, max_length=128)
    role: str = "admin"  # owner | kitchen_lead | admin


# ---------- Menu ----------

class MenuItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    recipe: str = ""
    cost_per_portion: float = Field(default=0, ge=0)
    min_batch: int = Field(default=1, ge=1)
    track_trends: bool = False
    trend_keyword: str | None = None


class MenuItemUpdate(BaseModel):
    name: str | None = None
    recipe: str | None = None
    cost_per_portion: float | None = Field(default=None, ge=0)
    min_batch: int | None = Field(default=None, ge=1)
    active: bool | None = None
    track_trends: bool | None = None
    trend_keyword: str | None = None


class MenuItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    kitchen_id: int
    name: str
    recipe: str
    cost_per_portion: float
    min_batch: int
    active: bool
    track_trends: bool
    trend_keyword: str | None


# ---------- Orders ----------

class OrderCreate(BaseModel):
    menu_item_id: int
    date: DateT
    qty: int = Field(ge=0)
    customer: str | None = None
    note: str | None = None


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    menu_item_id: int
    date: DateT
    qty: int
    customer: str | None
    note: str | None


class OrderTotal(BaseModel):
    menu_item_id: int
    menu_item_name: str
    total_qty: int


# ---------- Plan ----------

class PlanCard(BaseModel):
    menu_item_id: int
    menu_item_name: str
    date: DateT
    confirmed_orders: int
    estimated_extra: float
    buffer_qty: int
    recommended: int
    min_batch: int
    confidence: str
    reason: str
    engine: str
    trend_velocity: float | None = None
    recommendation_id: int | None = None
    final_qty: int | None = None


class PlanResponse(BaseModel):
    kitchen_id: int
    date: DateT
    buffer_pct: float
    cards: list[PlanCard]
    approved: bool = False


class OverrideRequest(BaseModel):
    menu_item_id: int
    final_qty: int = Field(ge=0)
    reason: str = "other"  # event | rain | promo | other
    date: DateT | None = None


# ---------- Daily log ----------

class LogEntry(BaseModel):
    menu_item_id: int
    produced: int = Field(ge=0)
    sold: int = Field(ge=0)
    leftover: int = Field(ge=0)
    sold_out_flag: bool = False
    sold_out_time: TimeT | None = None


class LogSubmit(BaseModel):
    date: DateT
    entries: list[LogEntry]


class LogWarning(BaseModel):
    menu_item_id: int
    message: str


class LogSubmitResponse(BaseModel):
    saved: int
    warnings: list[LogWarning]


class LogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    menu_item_id: int
    date: DateT
    produced: int
    sold: int
    leftover: int
    sold_out_flag: bool
    sold_out_time: TimeT | None


# ---------- Results ----------

class ResultsSummary(BaseModel):
    from_date: DateT
    to_date: DateT
    leftover_pct: float
    total_produced: int
    total_sold: int
    total_leftover: int
    waste_cost: float
    estimated_cost_avoided: float
    baseline_leftover_pct: float | None = None
    stockouts: int
    completeness_pct: float
    currency: str


class DishOverproduction(BaseModel):
    menu_item_id: int
    menu_item_name: str
    total_leftover: int
    total_produced: int
    leftover_pct: float
    waste_cost: float


class TimePoint(BaseModel):
    date: DateT
    leftover_pct: float


# ---------- ML ----------

class MLStatus(BaseModel):
    kitchen_id: int
    active: bool
    engine_in_use: str
    version: int | None
    trained_at: str | None
    n_samples: int
    metrics: dict | None


class ImportResult(BaseModel):
    imported: int
    skipped: int
    errors: list[str]


# ---------- Trends ----------

class TrendSignalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    source: str
    keyword: str
    date: DateT
    value: float
    velocity: float
    fetched_at: str