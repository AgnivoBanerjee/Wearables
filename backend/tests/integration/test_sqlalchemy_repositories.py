from datetime import datetime, timedelta, timezone

import pytest

from adapters.sqlalchemy_repositories import SqlAlchemyDevicesRepository, SqlAlchemyReadingsRepository
from domain.models import Reading


@pytest.mark.integration
def test_add_and_latest_round_trip():
    repo = SqlAlchemyReadingsRepository()
    device_id = "test-device-round-trip"
    now = datetime.now(timezone.utc)
    repo.add(Reading(device_id=device_id, characteristic="heart_rate", value=70.0, ts=now - timedelta(seconds=2)))
    repo.add(Reading(device_id=device_id, characteristic="heart_rate", value=75.0, ts=now))

    latest = repo.latest(device_id, "heart_rate", limit=1)

    assert len(latest) == 1
    assert latest[0].value == 75.0


@pytest.mark.integration
def test_window_returns_readings_in_range():
    repo = SqlAlchemyReadingsRepository()
    device_id = "test-device-window"
    now = datetime.now(timezone.utc)
    repo.add(Reading(device_id=device_id, characteristic="step_count", value=10.0, ts=now - timedelta(hours=2)))
    repo.add(Reading(device_id=device_id, characteristic="step_count", value=20.0, ts=now))

    results = repo.window(device_id, now - timedelta(minutes=1), now + timedelta(minutes=1))

    assert len(results) == 1
    assert results[0].value == 20.0


@pytest.mark.integration
def test_devices_repository_touch_creates_and_updates():
    repo = SqlAlchemyDevicesRepository()
    device_id = "test-device-touch"
    ts1 = datetime.now(timezone.utc) - timedelta(minutes=1)
    ts2 = datetime.now(timezone.utc)

    device = repo.touch(device_id, ts1)
    assert device.status == "online"
    assert device.last_seen == ts1

    device = repo.touch(device_id, ts2)
    assert device.last_seen == ts2
