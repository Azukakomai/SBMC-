"""Google Trends scraping via unofficial `pytrends` (pin urllib3<2).

Verified working; no official API. Fragile + ToS risk; cache + rate-limit + graceful fallback.
"""
from __future__ import annotations

from datetime import date

from ..config import get_settings
from .base import TrendPoint, TrendProvider, TrendSeries, TrendUnavailable

settings = get_settings()


class GoogleTrendsProvider(TrendProvider):
    source = "google_trends"

    def __init__(self, geo: str | None = None, hl: str | None = None, timeframe: str | None = None, retries: int = 2):
        self.geo = geo or settings.trends_geo
        self.hl = hl or settings.trends_hl
        self.timeframe = timeframe or settings.trends_timeframe
        self.retries = retries

    def fetch(self, keyword: str, timeframe: str | None = None, geo: str | None = None, **kwargs) -> TrendSeries:
        try:
            from pytrends.request import TrendReq
        except Exception as e:  # pragma: no cover
            raise TrendUnavailable(f"pytrends not installed: {e}") from e

        try:
            pt = TrendReq(hl=self.hl, tz=420, timeout=(10, int(settings.http_timeout_seconds)),
                          retries=self.retries, backoff_factor=0.5)
            pt.build_payload([keyword], timeframe=timeframe or self.timeframe, geo=geo or self.geo)
            df = pt.interest_over_time()
        except Exception as e:
            raise TrendUnavailable(f"Google Trends scrape failed: {e}") from e

        if df is None or df.empty or keyword not in df.columns:
            raise TrendUnavailable("Google Trends returned no data")

        pts: list[TrendPoint] = []
        for idx, row in df.iterrows():
            if bool(row.get("isPartial", False)):
                continue  # drop partial current day
            try:
                d = idx.date() if hasattr(idx, "date") else idx
                val = float(row[keyword])
            except Exception:
                continue
            pts.append(TrendPoint(date=d, value=val))

        if not pts:
            raise TrendUnavailable("Google Trends: no complete data points")
        return TrendSeries(source=self.source, keyword=keyword, points=pts,
                           raw_meta={"geo": self.geo, "timeframe": timeframe or self.timeframe})
