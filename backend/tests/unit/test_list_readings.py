import pytest

from application.list_readings import ListReadings


class FakeReadingsRepo:
    def __init__(self):
        self.latest_calls = []
        self.window_calls = []

    def add(self, reading):
        pass

    def latest(self, device_id, characteristic, limit=1):
        self.latest_calls.append((device_id, characteristic, limit))
        return ["fake-latest"]

    def window(self, device_id, since, until):
        self.window_calls.append((device_id, since, until))
        return ["fake-window"]


@pytest.mark.unit
def test_latest_delegates_to_repo():
    repo = FakeReadingsRepo()
    use_case = ListReadings(repo)

    result = use_case.latest("sim-device-001", "heart_rate", limit=5)

    assert result == ["fake-latest"]
    assert repo.latest_calls == [("sim-device-001", "heart_rate", 5)]


@pytest.mark.unit
def test_window_delegates_to_repo():
    repo = FakeReadingsRepo()
    use_case = ListReadings(repo)

    result = use_case.window("sim-device-001", "since", "until")

    assert result == ["fake-window"]
    assert repo.window_calls == [("sim-device-001", "since", "until")]
