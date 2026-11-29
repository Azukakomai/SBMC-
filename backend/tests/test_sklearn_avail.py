"""Verifies the scikit-learn ML engine works; skips gracefully if sklearn can't load in this env."""
import numpy as np
import pytest


def test_sklearn_available_and_fits():
    from app.ml.model import model_factory, sklearn_available

    if not sklearn_available():
        pytest.skip("scikit-learn could not be imported in this environment; baseline mode is used")
    m = model_factory()
    rng = np.random.default_rng(0)
    X = rng.random((80, 18))
    y = rng.random(80)
    m.fit(X, y)
    assert m.predict(X[:1]).shape == (1,)
