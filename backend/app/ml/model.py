"""scikit-learn model wrapper: train / persist / predict."""
from __future__ import annotations

import numpy as np

try:
    import joblib
    from sklearn.ensemble import HistGradientBoostingRegressor
except Exception:  # pragma: no cover - sklearn optional; app degrades to baseline
    joblib = None
    HistGradientBoostingRegressor = None

from .features import FEATURE_NAMES


def sklearn_available() -> bool:
    return HistGradientBoostingRegressor is not None


def model_factory():
    """NaN-tolerant gradient boosting; robust defaults for small kitchen datasets."""
    if HistGradientBoostingRegressor is None:
        raise RuntimeError("scikit-learn is not installed")
    return HistGradientBoostingRegressor(
        max_iter=200,
        learning_rate=0.08,
        max_depth=None,
        max_leaf_nodes=31,
        min_samples_leaf=5,
        l2_regularization=1.0,
        early_stopping=False,
        random_state=42,
    )


class DemandModel:
    def __init__(self):
        self.model = None
        self.feature_names = FEATURE_NAMES
        self.n_samples = 0

    def fit(self, X: np.ndarray, y: np.ndarray) -> "DemandModel":
        self.model = model_factory()
        self.model.fit(X, y)
        self.n_samples = int(len(y))
        return self

    def predict_total_sold(self, row: list[float]) -> float:
        if self.model is None:
            raise RuntimeError("model not trained")
        X = np.asarray([row], dtype=float)
        pred = float(self.model.predict(X)[0])
        return max(0.0, pred)

    def save(self, path: str) -> None:
        if joblib is None:
            raise RuntimeError("joblib not installed")
        joblib.dump({"model": self.model, "feature_names": self.feature_names, "n_samples": self.n_samples}, path)

    @classmethod
    def load(cls, path: str) -> "DemandModel":
        if joblib is None:
            raise RuntimeError("joblib not installed")
        data = joblib.load(path)
        obj = cls()
        obj.model = data["model"]
        obj.feature_names = data.get("feature_names", FEATURE_NAMES)
        obj.n_samples = data.get("n_samples", 0)
        return obj
