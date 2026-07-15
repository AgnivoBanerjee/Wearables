import pytest

from domain.models import DeviceStatus
from domain.state_machine import ConnectionStateMachine, IllegalTransitionError


@pytest.mark.unit
def test_starts_advertising():
    sm = ConnectionStateMachine()
    assert sm.status == DeviceStatus.ADVERTISING


@pytest.mark.unit
def test_legal_transition_sequence_through_a_reconnect():
    sm = ConnectionStateMachine()
    sm.transition_to(DeviceStatus.CONNECTED)
    sm.transition_to(DeviceStatus.STREAMING)
    sm.transition_to(DeviceStatus.DISCONNECTED)
    sm.transition_to(DeviceStatus.RECONNECTING)
    sm.transition_to(DeviceStatus.CONNECTED)
    assert sm.status == DeviceStatus.CONNECTED


@pytest.mark.unit
def test_illegal_transition_raises():
    sm = ConnectionStateMachine()
    with pytest.raises(IllegalTransitionError):
        sm.transition_to(DeviceStatus.STREAMING)
