"""Connection state machine — mirrors what real BLE peripheral firmware
tracks (docs/03 §2). Only the transitions listed below are legal; anything
else raises rather than silently accepting a bad state.

IDLE (powered-off) is unused in v1 since the simulator process's lifetime
is the device's powered-on lifetime — it starts already ADVERTISING.
"""
from __future__ import annotations

from domain.models import DeviceStatus

_TRANSITIONS: dict[DeviceStatus, set[DeviceStatus]] = {
    DeviceStatus.IDLE: {DeviceStatus.ADVERTISING},
    DeviceStatus.ADVERTISING: {DeviceStatus.CONNECTED},
    DeviceStatus.CONNECTED: {DeviceStatus.STREAMING, DeviceStatus.DISCONNECTED},
    DeviceStatus.STREAMING: {DeviceStatus.DISCONNECTED},
    DeviceStatus.DISCONNECTED: {DeviceStatus.RECONNECTING, DeviceStatus.ADVERTISING},
    DeviceStatus.RECONNECTING: {DeviceStatus.CONNECTED, DeviceStatus.DISCONNECTED},
}


class IllegalTransitionError(RuntimeError):
    """Raised when a transition isn't in the legal-transitions table."""


class ConnectionStateMachine:
    def __init__(self, initial: DeviceStatus = DeviceStatus.ADVERTISING) -> None:
        self._status = initial

    @property
    def status(self) -> DeviceStatus:
        return self._status

    def transition_to(self, target: DeviceStatus) -> None:
        if target not in _TRANSITIONS[self._status]:
            raise IllegalTransitionError(f"{self._status} -> {target} is not a legal transition")
        self._status = target
