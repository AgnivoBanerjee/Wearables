"""Bounded ring buffer for readings collected while disconnected.

Oldest-dropped-when-full is a business rule about acceptable data loss for
an intermittently-connected device (docs/01 §5), not an I/O concern —
hence domain, not adapter, and has no knowledge of what will drain it.
"""
from __future__ import annotations

from collections import deque
from typing import Deque, Generic, TypeVar

T = TypeVar("T")


class ReadingBuffer(Generic[T]):
    def __init__(self, capacity: int = 500) -> None:
        self._capacity = capacity
        self._items: Deque[T] = deque(maxlen=capacity)
        self._dropped = 0

    def push(self, item: T) -> None:
        if len(self._items) == self._capacity:
            self._dropped += 1
        self._items.append(item)

    def drain(self) -> list[T]:
        drained = list(self._items)
        self._items.clear()
        return drained

    def __len__(self) -> int:
        return len(self._items)

    @property
    def dropped_count(self) -> int:
        return self._dropped
