"""Mastodon public-search scraping (open API, no key). Post-count velocity.

Mastodon instances are independent; niche dishes may have no posts. Requires MASTODON_INSTANCE.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

import httpx

from ..config import get_settings
from .base import TrendPoint, TrendProvider, TrendSeries, TrendUnavailable

settings = get_settings()


class MastodonProvider(TrendProvider):
    source = "mastodon"

    def __init__(self, instance: str | None = None, window_days: int = 7):
        self.instance = (instance or settings.mastodon_instance).rstrip("/")
        self.window_days = window_days

    def fetch(self, keyword: str, **kwargs) -> TrendSeries:
        url = f"{self.instance}/api/v2/search"
        try:
            r = httpx.get(url, params={"q": keyword, "type": "statuses", "limit": 40, "resolve": "false"},
                          timeout=settings.http_timeout_seconds,
                          headers={"User-Agent": settings.reddit_user_agent})
            r.raise_for_status()
            data = r.json()
        except Exception as e:
            raise TrendUnavailable(f"Mastodon search failed: {e}") from e

        statuses = data.get("statuses", []) if isinstance(data, dict) else []
        # bucket posts by day from created_at
        today = datetime.now(timezone.utc).date()
        counts: dict[date, float] = {}
        for s in statuses:
            ca = s.get("created_at")
            if not ca:
                continue
            try:
                d = datetime.fromisoformat(ca.replace("Z", "+00:00")).date()
            except Exception:
                continue
            counts[d] = counts.get(d, 0.0) + 1.0

        # produce a daily series across the window
        pts = [TrendPoint(date=today - timedelta(days=i), value=counts.get(today - timedelta(days=i), 0.0))
               for i in range(self.window_days, -1, -1)]
        return TrendSeries(source=self.source, keyword=keyword, points=pts, raw_meta={"instance": self.instance, "n_posts": len(statuses)})
