"""Reddit velocity.

Anonymous scraping of reddit.com `*.json` is blocked (HTTP 403). Provide an OFFICIAL free OAuth app
(REDDIT_CLIENT_ID/SECRET + user agent); otherwise raise TrendUnavailable → neutral fallback.
"""
from __future__ import annotations

from datetime import datetime, timezone

import httpx

from ..config import get_settings
from .base import TrendPoint, TrendProvider, TrendSeries, TrendUnavailable

settings = get_settings()


class RedditProvider(TrendProvider):
    source = "reddit"

    def __init__(self, window_days: int = 7):
        self.window_days = window_days

    def _oauth_token(self) -> str | None:
        if not (settings.reddit_client_id and settings.reddit_client_secret):
            return None
        try:
            r = httpx.post(
                "https://www.reddit.com/api/v1/access_token",
                auth=(settings.reddit_client_id, settings.reddit_client_secret),
                data={"grant_type": "client_credentials"},
                headers={"User-Agent": settings.reddit_user_agent},
                timeout=settings.http_timeout_seconds,
            )
            r.raise_for_status()
            return r.json().get("access_token")
        except Exception:
            return None

    def fetch(self, keyword: str, **kwargs) -> TrendSeries:
        token = self._oauth_token()
        headers = {"User-Agent": settings.reddit_user_agent}
        if token:
            base = "https://oauth.reddit.com"
            headers["Authorization"] = f"bearer {token}"
        else:
            base = "https://www.reddit.com"  # anonymous scrape attempt (usually 403)

        try:
            r = httpx.get(f"{base}/search.json", params={"q": keyword, "limit": 50, "sort": "new", "t": "week"},
                          headers=headers, timeout=settings.http_timeout_seconds)
            r.raise_for_status()
            data = r.json()
        except Exception as e:
            raise TrendUnavailable(f"Reddit search failed (anonymous scraping blocked; need official OAuth app): {e}") from e

        today = datetime.now(timezone.utc).date()
        counts: dict = {}
        children = data.get("data", {}).get("children", []) if isinstance(data, dict) else []
        for c in children:
            d = c.get("data", {})
            created = d.get("created_utc")
            if not created:
                continue
            day = datetime.fromtimestamp(float(created), tz=timezone.utc).date()
            counts[day] = counts.get(day, 0.0) + 1.0

        from datetime import timedelta
        pts = [TrendPoint(date=today - timedelta(days=i), value=counts.get(today - timedelta(days=i), 0.0))
               for i in range(self.window_days, -1, -1)]
        return TrendSeries(source=self.source, keyword=keyword, points=pts, raw_meta={"n_posts": len(children), "oauth": bool(token)})
