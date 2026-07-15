from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from delivery.main import app

client = TestClient(app)


@pytest.mark.integration
def test_ingest_requires_auth():
    response = client.post("/ingest", json={"device_id": "d1", "readings": []})
    assert response.status_code == 401


@pytest.mark.integration
def test_ingest_then_read_back():
    device_id = "test-device-api"
    now = datetime.now(timezone.utc).isoformat()
    payload = {
        "device_id": device_id,
        "readings": [
            {"characteristic": "heart_rate", "value": 72.0, "ts": now},
            {"characteristic": "heart_rate", "value": 999.0, "ts": now},
        ],
    }

    response = client.post("/ingest", json=payload, headers={"Authorization": "Bearer dev-demo-token"})
    assert response.status_code == 200
    body = response.json()
    assert body["accepted"] == 1
    assert body["rejected"] == 1

    response = client.get(
        "/readings",
        params={"device_id": device_id, "characteristic": "heart_rate", "limit": 1},
        headers={"Authorization": "Bearer dev-demo-token"},
    )
    assert response.status_code == 200
    readings = response.json()
    assert len(readings) == 1
    assert readings[0]["value"] == 72.0
