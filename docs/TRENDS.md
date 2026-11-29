# Trends Data Source — Social Media & Google Search Velocity

You asked: *"add social media/google search velocity for a certain dish to include as one of the
source of data. And find a way to scrap data for that pls. if it isnt possible pls let me know."*

**Short answer:** Google-search velocity for a dish **is scrapable** and I implemented it; social
media is **partly** scrapable; full social coverage needs **official API keys**. Scraping works
today but is **not guaranteed** (sites change, rate-limit, block, and have Terms-of-Service). The
app degrades gracefully if scraping fails.

## What "velocity" means

For a chosen dish (`MenuItem.track_trends = true`, `trend_keyword` set, e.g. "nasi goreng"), per day:

```
velocity = current_signal / trailing_mean(signal, window=28d)     # 1.0 = normal, >1 rising, <1 falling
zscore   = (current - trailing_mean) / trailing_std
```

- **`search_velocity`** from Google Trends interest.
- **`social_velocity`** from social post counts (Mastodon/Reddit/Bluesky…).
These become ML features (`app/ml/features.py`) and are shown on the plan card.

## Google Trends scraping (VERIFIED)

Google Trends has **no official public API**. The working approach is scraping the same endpoints
its web app uses, via the unofficial **`pytrends`** library, with **`urllib3<2` pinned** (pytrends
4.9.2 passes `method_whitelist`, removed in urllib3 2.x → `TypeError` otherwise).

Verified in this sandbox:

```python
from pytrends.request import TrendReq
pt = TrendReq(hl="id-ID", tz=420, timeout=(10, 30), retries=2, backoff_factor=0.5)
pt.build_payload(["nasi goreng"], timeframe="today 3-m", geo="ID")
df = pt.interest_over_time()        # 93 daily rows; columns: 'nasi goreng', 'isPartial'
```

- Drop `isPartial` rows (today is partial). `timeframe="today 3-m"` daily; `"today 12-m"` weekly; `geo="ID"` etc.
- Cache results; rate-limit; backoff; optional proxy; small `retries`.

### Feasibility & risks (honest)

- **Technically possible** today; **not guaranteed**: undocumented endpoints change; **HTTP 429** rate-limiting; `429`/blocking under volume; needs proxies at scale; interest scores are **relative (0–100), not absolute counts**.
- **Legal/ToS**: scraping may violate Google's Terms of Service; for production, prefer an **official API** if/when Google offers one, and consider a commercial data provider. Use scraped data responsibly, cache it, don't hammer.

## Social media scraping (PARTLY)

| Platform | Scrape? | Reality |
|---|---|---|
| **Google Trends** | ✅ | verified here |
| **Mastodon** | ✅ | public search API `GET /api/v2/search` (verified reachable; often empty for niche dishes) |
| **Reddit** | ⚠️ | anonymous `*.json` **403-blocked**; use **official free OAuth** app (`REDDIT_CLIENT_ID/SECRET`) |
| **Bluesky** | ⚠️ | public API `app.bsky.feed.searchPosts`; **403 in this sandbox** (IP block); optional token |
| **X / Twitter** | ❌ | no anonymous scraping; **official API (paid)** required; scraping violates ToS |
| **Instagram** | ❌ | login wall; scraping violates ToS; official **Graph API** (app review) only |
| **TikTok** | ❌ | anti-bot; official **Research/Commercial API** only |
| **Facebook** | ❌ | login wall; official **Graph API** only |

## Implementation in this app

`app/trends/`:

- `base.py` — `TrendProvider` ABC, `TrendSignal`, `TrendUnavailable`.
- `google_trends.py` — `GoogleTrendsProvider` (pytrends scraper) → daily series + `velocity`.
- `mastodon.py` — `MastodonProvider` (public search scrape) → post-count velocity.
- `reddit.py` — `RedditProvider` (scrape attempt + optional OAuth app).
- `service.py` — `TrendService.refresh(...)`: fetch → cache in `TrendSignal` → `velocity_for(...)`.
- **Fallback:** any provider error → `velocity = 1.0` (neutral), `source_status="unavailable"`, recommendation continues.
- **Scheduler:** daily `POST /trends/refresh`; single scheduler/leader; don't scale scraping horizontally.

API keys are read from env (`REDDIT_*`, `BLUESKY_*`, `X_*`, `MASTODON_INSTANCE`, …); all optional.

## Bottom line

Scraping **is** possible for Google Trends (verified) and for open social APIs; it is **not**
reliably possible for X/Instagram/TikTok/Facebook without official API keys. If you need guaranteed
social coverage, use each platform's official API. The system works without trends if scraping
fails. I'm flagging the ToS/robustness risks so you can decide.
