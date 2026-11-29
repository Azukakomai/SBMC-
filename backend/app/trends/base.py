"""Trend provider abstraction."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import date


class TrendUnavailable(Exception):
    """Scraping/API failed; caller falls back to neutral velocity."""


@dataclass
class TrendPoint:
    date: date
    value: float


@dataclass
class TrendSeries:
    source: str
    keyword: str
    points: list[TrendPoint] = field(default_factory=list)
    raw_meta: dict | None = None


def compute_velocity(points: list[TrendPoint], window_days: int = 28) -> list[TrendPoint]:
    """velocity per point = value / trailing mean over `window_days` (excluding current)."""
    pts = sorted(points, key=lambda p: p.date)
    out: list[TrendPoint] = []
    for i, p in enumerate(pts):
        prior = [q.value for q in pts[max(0, i - window_days):i]]
        trailing_mean = (sum(prior) / len(prior)) if prior else None
        vel = (p.value / trailing_mean) if (trailing_mean and trailing_mean > 0) else 1.0
        out.append(TrendPoint(date=p.date, value=vel))
    return out


def latest_velocity(series: TrendSeries, window_days: int = 28) -> float:
    if not series.points:
        return 1.0
    vel = compute_velocity(series.points, window_days)
    return vel[-1].value if vel else 1.0


class TrendProvider(ABC):
    source: str = "unknown"

    @abstractmethod
    def fetch(self, keyword: str, **kwargs) -> TrendSeries:
        """Return raw time series. Raise TrendUnavailable on failure."""
