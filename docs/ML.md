# Machine-Learning Engine

DapurPresisi ships a real ML engine but keeps a **transparent rule baseline** and only uses ML when
it **provably beats the baseline** out-of-sample (SRS: *"add ML only if it beats the baseline"*;
your instruction: *"the system will have a machine learning engine"*).

## Two layers

### 1. Baseline (always on, transparent)

```
comparable      = last N (default 4) DailyLogs on the SAME weekday as target (else recent days)
comparable_avg  = mean(comparable.sold)
past_confirmed  = mean(confirmed qty on those comparable dates)
estimated_extra = max(0, comparable_avg − past_confirmed)
recommended     = round_up_to_min_batch( confirmed + estimated_extra + buffer_qty , min_batch )
buffer_qty      = ceil( (confirmed + estimated_extra) * buffer_pct )
```

Matches SRS screen: `Confirmed 30 + Estimated extra 20 + Buffer 3 = Recommended 53`.

### 2. ML model (scikit-learn)

- **`HistGradientBoostingRegressor`**, one model per kitchen, target `sold`.
- **Features** (`features.py`, computed only from data strictly before the target day — no leakage):
  `weekday`, `day_of_month`, `month`, `week_of_year`, `is_weekend`, `operating_day`,
  `confirmed_qty`, `dish_id`, `dish_mean`, `dish_median`, `dish_std`, `recent_7_mean`,
  `recent_28_mean`, `leftover_rate`, `sold_out_rate`, `days_since_start`,
  `search_velocity`, `social_velocity`.
- **Serving:** `estimated_extra = max(0, predicted_total_sold − confirmed)`; then `+ buffer`, `min_batch` rounding (same wrapper as baseline).

## Evaluation & activation

`evaluate.py`, rolling-origin backtest on the most recent K days:

- Baseline and ML are scored on the **same holdout**.
- `WAPE = Σ|err| / Σ actual`, `MAE`, `MAPE`.
- **Activation:** `ML_ACTIVE if WAPE_ml < WAPE_baseline * (1 − 0.02) and n_test >= min_samples`.
- Store metrics in `ModelVersion.metrics`; expose `/ml/metrics`, `/ml/status`.

## Cold start

`< min_train_samples` history → baseline only, confidence `Low`. Recommendations never fail for lack of data.

## Confidence

- `Low`: <4 comparable points (or no history).
- `Medium`: 4–11 comparable points.
- `High`: ≥12 points **and** ML active with good backtest (low residual / high WAPE margin).

## Training

`POST /ml/train` or nightly scheduler; rebuild features; backtest; save joblib artifact to `MODEL_DIR`;
create `ModelVersion`; atomically flip `active`. Trends are refreshed before training so velocity
features are populated.

## Persistence

`MODEL_DIR` (local volume; **S3/GCS** in cloud). Artifacts versioned; rollback by re-activating a `ModelVersion`.
