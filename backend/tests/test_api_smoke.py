"""End-to-end smoke test of the FastAPI app with a temp sqlite DB."""
from fastapi.testclient import TestClient


def make_client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///" + str(tmp_path / "smoke.db").replace("\\", "/"))
    monkeypatch.setenv("MODEL_DIR", str(tmp_path / "models"))
    monkeypatch.setenv("TRENDS_ENABLED", "false")
    monkeypatch.setenv("SCHEDULER_ENABLED", "false")
    # reset cached settings + engine
    from app.config import get_settings
    get_settings.cache_clear()
    import app.database as database
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    db_url = "sqlite:///" + str(tmp_path / "smoke.db").replace("\\", "/")
    database.engine = create_engine(db_url, connect_args={"check_same_thread": False})
    database.SessionLocal = sessionmaker(bind=database.engine, expire_on_commit=False)
    from app.main import app
    return TestClient(app)


def test_full_flow(tmp_path, monkeypatch):
    client = make_client(tmp_path, monkeypatch)
    with client:
        assert client.get("/health").json()["status"] == "ok"

        reg = client.post("/auth/register", json={"kitchen_name": "Warung Ibu", "email": "a@b.com", "password": "secret123"})
        assert reg.status_code == 201, reg.text
        token = reg.json()["access_token"]
        H = {"Authorization": "Bearer " + token}

        # add dish
        m = client.post("/menu", json={"name": "Chicken Rice", "cost_per_portion": 12000, "min_batch": 1}, headers=H)
        assert m.status_code == 201, m.text
        item_id = m.json()["id"]

        # log some history
        for i in range(1, 15):
            day = f"2026-01-{i:02d}"
            r = client.post("/logs", json={"date": day, "entries": [
                {"menu_item_id": item_id, "produced": 50, "sold": 45, "leftover": 5, "sold_out_flag": False}
            ]}, headers=H)
            assert r.status_code == 200, r.text
        # validation warning example
        r = client.post("/logs", json={"date": "2026-02-01", "entries": [
            {"menu_item_id": item_id, "produced": 10, "sold": 10, "leftover": 5, "sold_out_flag": False}
        ]}, headers=H)
        assert any(w["menu_item_id"] == item_id for w in r.json()["warnings"])

        # confirmed order for tomorrow
        order_date = "2026-02-07"
        r = client.post("/orders", json={"menu_item_id": item_id, "date": order_date, "qty": 30}, headers=H)
        assert r.status_code == 201, r.text

        # plan
        p = client.get(f"/plan/{order_date}", headers=H)
        assert p.status_code == 200, p.text
        card = p.json()["cards"][0]
        assert card["confirmed_orders"] == 30
        assert card["recommended"] >= 30
        assert card["confidence"] in ("Low", "Medium", "High")

        # approve + override
        assert client.post(f"/plan/{order_date}/approve", headers=H).status_code == 200
        ov = client.post("/plan/override", json={"menu_item_id": item_id, "final_qty": 99, "reason": "event", "date": order_date}, headers=H)
        assert ov.status_code == 201, ov.text

        # results
        s = client.get("/results/summary", headers=H)
        assert s.status_code == 200
        assert s.json()["total_produced"] >= 0

        # CSV export
        csv = client.get("/results/export.csv", headers=H)
        assert csv.status_code == 200 and "DapurPresisi" in csv.text

        # ML train (not enough samples -> inactive baseline, no crash)
        ml = client.post("/ml/train", headers=H)
        assert ml.status_code == 200, ml.text
        assert ml.json()["engine_in_use"] in ("baseline", "ml")
