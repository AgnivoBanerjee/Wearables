"""Business-rule validation for incoming readings.

Distinct from delivery/schemas.py's Pydantic validation: this validates
*meaning* (is 312 bpm a real heart rate?), Pydantic only validates *shape*
(types, required fields).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from domain.models import Reading

_RANGES = {
    "heart_rate": (20.0, 250.0),
    "battery_level": (0.0, 100.0),
    "step_count": (0.0, float("inf")),
}

_MAX_CLOCK_SKEW = timedelta(minutes=5)


class InvalidReadingError(ValueError):
    """Raised when a reading fails a domain business rule."""


def validate_reading(reading: Reading) -> None:
    bounds = _RANGES.get(reading.characteristic)
    if bounds is None:
        raise InvalidReadingError(f"unknown characteristic: {reading.characteristic}")

    low, high = bounds
    if not (low <= reading.value <= high):
        raise InvalidReadingError(
            f"{reading.characteristic}={reading.value} out of range [{low}, {high}]"
        )

    now = datetime.now(timezone.utc)
    if reading.ts > now + _MAX_CLOCK_SKEW:
        raise InvalidReadingError(f"ts {reading.ts} is in the future")
