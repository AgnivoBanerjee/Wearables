from datetime import datetime, timedelta, timezone

import pytest

from domain.models import Reading
from domain.validation import InvalidReadingError, validate_reading


def make_reading(characteristic="heart_rate", value=70.0, ts=None):
    return Reading(
        device_id="sim-device-001",
        characteristic=characteristic,
        value=value,
        ts=ts or datetime.now(timezone.utc),
    )


@pytest.mark.unit
def test_accepts_valid_heart_rate():
    validate_reading(make_reading(value=70.0))  # no raise


@pytest.mark.unit
def test_rejects_out_of_range_heart_rate():
    with pytest.raises(InvalidReadingError):
        validate_reading(make_reading(value=312.0))


@pytest.mark.unit
def test_rejects_negative_battery():
    with pytest.raises(InvalidReadingError):
        validate_reading(make_reading(characteristic="battery_level", value=-5.0))


@pytest.mark.unit
def test_rejects_future_timestamp():
    with pytest.raises(InvalidReadingError):
        validate_reading(make_reading(ts=datetime.now(timezone.utc) + timedelta(hours=1)))


@pytest.mark.unit
def test_rejects_unknown_characteristic():
    with pytest.raises(InvalidReadingError):
        validate_reading(make_reading(characteristic="foo"))
