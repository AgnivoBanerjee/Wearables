"""ListReadings use case — read-only queries over stored readings."""
from __future__ import annotations

from datetime import datetime

from application.ports import ReadingsRepository
from domain.models import Reading


class ListReadings:
    def __init__(self, readings_repo: ReadingsRepository) -> None:
        self._readings_repo = readings_repo

    def latest(self, device_id: str, characteristic: str, limit: int = 1) -> list[Reading]:
        return self._readings_repo.latest(device_id, characteristic, limit)

    def window(self, device_id: str, since: datetime, until: datetime) -> list[Reading]:
        return self._readings_repo.window(device_id, since, until)
