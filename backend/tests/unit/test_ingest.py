from datetime import datetime, timezone

import pytest

from application.ingest import IngestReadings
from domain.models import Reading


class FakeReadingsRepo:
    def __init__(self):
        self.added = []

    def add(self, reading):
        self.added.append(reading)

    def latest(self, device_id, characteristic, limit=1):
        return []

    def window(self, device_id, since, until):
        return []


class FakeDevicesRepo:
    def __init__(self):
        self.touched = []

    def touch(self, device_id, ts):
        self.touched.append((device_id, ts))
        return None


class FakeClock:
    def now(self):
        return datetime(2026, 1, 1, tzinfo=timezone.utc)


def make_use_case():
    readings_repo = FakeReadingsRepo()
    devices_repo = FakeDevicesRepo()
    use_case = IngestReadings(readings_repo, devices_repo, FakeClock())
    return use_case, readings_repo, devices_repo


@pytest.mark.unit
def test_persists_valid_readings_and_touches_device():
    use_case, readings_repo, devices_repo = make_use_case()
    now = datetime.now(timezone.utc)
    readings = [Reading(device_id="sim-device-001", characteristic="heart_rate", value=70.0, ts=now)]

    result = use_case("sim-device-001", readings)

    assert result.accepted == 1
    assert result.rejected == 0
    assert len(readings_repo.added) == 1
    assert devices_repo.touched == [("sim-device-001", datetime(2026, 1, 1, tzinfo=timezone.utc))]


@pytest.mark.unit
def test_rejects_invalid_readings_without_failing_the_batch():
    use_case, readings_repo, _ = make_use_case()
    now = datetime.now(timezone.utc)
    readings = [
        Reading(device_id="sim-device-001", characteristic="heart_rate", value=70.0, ts=now),
        Reading(device_id="sim-device-001", characteristic="heart_rate", value=999.0, ts=now),
    ]

    result = use_case("sim-device-001", readings)

    assert result.accepted == 1
    assert result.rejected == 1
    assert len(readings_repo.added) == 1
