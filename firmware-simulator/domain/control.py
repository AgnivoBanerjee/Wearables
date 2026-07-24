"""Control Point commands — the domain-level meaning of an inbound write,
independent of its binary encoding (docs/03 §4.5). gatt_codec (adapter)
is what translates bytes into these and these into a response; domain
never touches bytes directly.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SetPlaybackSpeedCommand:
    multiplier: float


@dataclass(frozen=True)
class RequestSyncCommand:
    pass


@dataclass(frozen=True)
class OtaStubCommand:
    version: str


@dataclass(frozen=True)
class SetActivityModeCommand:
    """Forces the waveform generator into an explicit demo mode
    ("workout"/"rest"/"sleep") instead of its natural probabilistic
    activity epochs — the live demo control panel's Activity buttons."""

    mode: str


@dataclass(frozen=True)
class ControlResult:
    success: bool
    message: str
