"""IngestReadings use case — validates and persists a batch of readings,
touching the owning device. Invalid readings are skipped and counted
rather than failing the whole batch, since real device data is noisy
(docs/05 §6).
"""
from __future__ import annotations

from dataclasses import dataclass

from application.ports import Clock, DevicesRepository, ReadingsRepository
from domain.models import Reading
from domain.validation import InvalidReadingError, validate_reading


@dataclass
class IngestResult:
    accepted: int
    rejected: int


class IngestReadings:
    def __init__(
        self,
        readings_repo: ReadingsRepository,
        devices_repo: DevicesRepository,
        clock: Clock,
    ) -> None:
        self._readings_repo = readings_repo
        self._devices_repo = devices_repo
        self._clock = clock

    def __call__(self, device_id: str, readings: list[Reading]) -> IngestResult:
        accepted = 0
        rejected = 0
        for reading in readings:
            try:
                validate_reading(reading)
            except InvalidReadingError:
                rejected += 1
                continue
            self._readings_repo.add(reading)
            accepted += 1

        self._devices_repo.touch(device_id, self._clock.now())
        return IngestResult(accepted=accepted, rejected=rejected)
