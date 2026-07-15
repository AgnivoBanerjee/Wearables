"""Signal models: heart-rate waveform and step cadence.

Both advance by an elapsed-seconds tick with no wall-clock or I/O knowledge,
so a demo run is reproducible from a seed and testable with no real time
passing.
"""
from __future__ import annotations

import random
from dataclasses import dataclass, field


@dataclass
class WaveformGenerator:
    """Resting baseline with jitter, interrupted by activity epochs that
    ramp heart rate up and back down over tens of simulated seconds —
    avoids the "obviously random" look of pure noise (docs/03 §3)."""

    seed: int = 42
    baseline_min: int = 62
    baseline_max: int = 75
    activity_peak: int = 150
    activity_chance_per_tick: float = 0.01
    _rng: random.Random = field(init=False, repr=False)
    _baseline: float = field(init=False)
    _current: float = field(init=False)
    _in_activity: bool = field(init=False, default=False)
    _activity_elapsed: float = field(init=False, default=0.0)
    _activity_duration: float = field(init=False, default=0.0)

    def __post_init__(self) -> None:
        self._rng = random.Random(self.seed)
        self._baseline = self._rng.uniform(self.baseline_min, self.baseline_max)
        self._current = self._baseline

    @property
    def is_active(self) -> bool:
        return self._in_activity

    def tick(self, elapsed_seconds: float) -> int:
        if not self._in_activity and self._rng.random() < self.activity_chance_per_tick:
            self._in_activity = True
            self._activity_elapsed = 0.0
            self._activity_duration = self._rng.uniform(30.0, 90.0)

        if self._in_activity:
            self._activity_elapsed += elapsed_seconds
            progress = self._activity_elapsed / self._activity_duration
            if progress >= 1.0:
                self._in_activity = False
                target = self._baseline
            else:
                ramp = progress * 2 if progress < 0.5 else (1 - progress) * 2
                target = self._baseline + ramp * (self.activity_peak - self._baseline)
        else:
            target = self._baseline

        jitter = self._rng.uniform(-1.5, 1.5)
        self._current += (target - self._current) * 0.3 + jitter
        return max(30, round(self._current))


@dataclass
class StepCadenceModel:
    """Cumulative step counter — increments at a realistic cadence while
    `active` (driven by WaveformGenerator.is_active), flat otherwise."""

    seed: int = 42
    min_cadence_per_sec: float = 1.5
    max_cadence_per_sec: float = 2.5
    _rng: random.Random = field(init=False, repr=False)
    _cumulative: int = field(init=False, default=0)
    _fractional: float = field(init=False, default=0.0)

    def __post_init__(self) -> None:
        self._rng = random.Random(self.seed)

    def tick(self, elapsed_seconds: float, *, active: bool) -> tuple[int, int]:
        """Advance by elapsed_seconds; returns (cumulative, delta_this_tick)."""
        if not active:
            return self._cumulative, 0
        cadence = self._rng.uniform(self.min_cadence_per_sec, self.max_cadence_per_sec)
        self._fractional += cadence * elapsed_seconds
        delta = int(self._fractional)
        self._fractional -= delta
        self._cumulative += delta
        return self._cumulative, delta
