"""Clock adapters implementing application.ports.ClockSource.

SystemClock is real wall-clock time. CompressedClock shortens wall-clock
sleeps by a speed multiplier while advancing the reported timestamp by the
un-shortened amount, so a full simulated day can be demoed in minutes
(docs/03 §3) without the domain layer knowing playback is compressed.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

logger = logging.getLogger(__name__)


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(timezone.utc)

    async def sleep(self, seconds: float) -> None:
        await asyncio.sleep(seconds)

    def set_speed(self, multiplier: float) -> None:
        logger.warning("SystemClock can't change speed at runtime (real wall-clock time) — ignored")


class CompressedClock:
    def __init__(self, speed: float = 1.0) -> None:
        self._speed = speed
        self._simulated_time = datetime.now(timezone.utc)

    def now(self) -> datetime:
        return self._simulated_time

    async def sleep(self, seconds: float) -> None:
        self._simulated_time += timedelta(seconds=seconds)
        await asyncio.sleep(seconds / self._speed)

    def set_speed(self, multiplier: float) -> None:
        self._speed = multiplier
