import pytest

from domain.buffer import ReadingBuffer


@pytest.mark.unit
def test_drain_returns_all_and_clears():
    buf = ReadingBuffer(capacity=5)
    for i in range(3):
        buf.push(i)
    assert buf.drain() == [0, 1, 2]
    assert len(buf) == 0


@pytest.mark.unit
def test_oldest_dropped_when_full():
    buf = ReadingBuffer(capacity=3)
    for i in range(5):
        buf.push(i)
    assert buf.drain() == [2, 3, 4]
    assert buf.dropped_count == 2
