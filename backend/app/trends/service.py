"""TrendService — fetch, cache in TrendSignal, compute velocity, graceful fallback."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import MenuItem, TrendSignal
from .base import TrendProvider, TrendUnavailable, compute_velocity
from .google_trends import GoogleTrendsProvider
from .mastodon import MastodonProvider
from .reddit import RedditProvider

settings = get_settings()

NEUTRAL = 1.0

SEARCH_SOURCES = ("google_trends",)
SOCIAL_SOURCES = ("mastodon", "reddit", "bluesky", "x", "instagram")


class TrendService:
    def __init__(self, db: Session, providers: list[TrendProvider] | None = None):
        self.db = db
        if providers is not None:
            self.providers = providers
        else:
            self.providers = [GoogleTrendsProvider(), MastodonProvider(), RedditProvider()]

    # ---- read ----
    def velocity_for(self, kitchen_id: int, menu_item_id: int, day: date) -> tuple[float, float]:
        """Return (search_velocity, social_velocity) for `day`, neutral 1.0 if unavailable."""
        search = self._latest_velocity(kitchen_id, menu_item_id, SEARCH_SOURCES, day)
        social = self._latest_velocity(kitchen_id, menu_item_id, SOCIAL_SOURCES, day)
        return search, social

    def _latest_velocity(self, kitchen_id: int, menu_item_id: int, sources: tuple[str, ...], day: date) -> float:
        # cached signal on/just before `day`
        rows = self.db.scalars(
            select(TrendSignal).where(
                TrendSignal.kitchen_id == kitchen_id,
                TrendSignal.menu_item_id == menu_item_id,
                TrendSignal.source.in_(sources),
                TrendSignal.date <= day,
            ).order_by(TrendSignal.date.desc()).limit(200)
        ).all()
        if not rows:
            return NEUTRAL
        # average latest velocity across sources present
        latest_by_source: dict[str, float] = {}
        for r in rows:
            if r.source not in latest_by_source:
                latest_by_source[r.source] = float(r.velocity)
        if not latest_by_source:
            return NEUTRAL
        vals = list(latest_by_source.values())
        return sum(vals) / len(vals)

    # ---- refresh (scrape) ----
    def refresh_kitchen(self, kitchen_id: int) -> dict:
        items = self.db.scalars(
            select(MenuItem).where(MenuItem.kitchen_id == kitchen_id, MenuItem.track_trends.is_(True), MenuItem.active.is_(True))
        ).all()
        summary = {"kitchen_id": kitchen_id, "items": len(items), "results": []}
        for item in items:
            keyword = item.trend_keyword or item.name
            for provider in self.providers:
                res = self._refresh_one(kitchen_id, item.id, keyword, provider)
                summary["results"].append(res)
        return summary

    def _refresh_one(self, kitchen_id: int, menu_item_id: int, keyword: str, provider: TrendProvider) -> dict:
        out = {"menu_item_id": menu_item_id, "source": provider.source, "keyword": keyword, "ok": False, "points": 0, "error": None}
        try:
            series = provider.fetch(keyword)
        except TrendUnavailable as e:
            out["error"] = str(e)
            return out
        except Exception as e:  # never let scraping break the app
            out["error"] = f"unexpected: {e}"
            return out

        vel_series = compute_velocity(series.points, settings.trends_window_days)
        vel_by_date = {v.date: v.value for v in vel_series}
        fetched = datetime.now(timezone.utc)
        for p in series.points:
            velocity = vel_by_date.get(p.date, NEUTRAL)
            self._upsert(kitchen_id, menu_item_id, provider.source, keyword, p.date, p.value, velocity, fetched, series.raw_meta)
        out["ok"] = True
        out["points"] = len(series.points)
        self.db.commit()
        return out

    def _upsert(self, kitchen_id, menu_item_id, source, keyword, day, value, velocity, fetched, raw) -> None:
        existing = self.db.scalar(
            select(TrendSignal).where(
                TrendSignal.kitchen_id == kitchen_id,
                TrendSignal.menu_item_id == menu_item_id,
                TrendSignal.source == source,
                TrendSignal.keyword == keyword,
                TrendSignal.date == day,
            )
        )
        if existing:
            existing.value = value
            existing.velocity = velocity
            existing.fetched_at = fetched
            existing.raw = raw
        else:
            self.db.add(TrendSignal(
                kitchen_id=kitchen_id, menu_item_id=menu_item_id, source=source, keyword=keyword,
                date=day, value=value, velocity=velocity, fetched_at=fetched, raw=raw,
            ))

    def recent_signals(self, kitchen_id: int, menu_item_id: int | None = None, days: int = 30) -> list[TrendSignal]:
        since = datetime.now(timezone.utc).date() - timedelta(days=days)
        q = select(TrendSignal).where(TrendSignal.kitchen_id == kitchen_id, TrendSignal.date >= since)
        if menu_item_id is not None:
            q = q.where(TrendSignal.menu_item_id == menu_item_id)
        return list(self.db.scalars(q.order_by(TrendSignal.date.desc())).all())
