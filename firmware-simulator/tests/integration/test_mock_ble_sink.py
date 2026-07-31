import asyncio

import pytest
import websockets

from adapters import control_pb2, gatt_codec
from adapters.clock import CompressedClock
from adapters.mock_ble_sink import MockBleReadingsSink
from application.sampling import SamplingUseCase
from domain.state_machine import ConnectionStateMachine
from domain.waveform import StepCadenceModel, WaveformGenerator


def make_use_case(sink):
    return SamplingUseCase(
        device_id="sim-device-001",
        waveform=WaveformGenerator(seed=1),
        steps=StepCadenceModel(seed=1),
        state_machine=ConnectionStateMachine(),
        clock=CompressedClock(speed=1000.0),
        sink=sink,
        tick_seconds=0.05,
    )


@pytest.mark.integration
async def test_client_receives_binary_gatt_frames():
    sink = MockBleReadingsSink()
    use_case = make_use_case(sink)

    server = await websockets.serve(sink.make_handler(use_case), "localhost", 8790)
    try:
        async with websockets.connect("ws://localhost:8790") as client:
            await asyncio.sleep(0.05)  # let the server-side handler register the client
            await use_case.tick()
            frame = await asyncio.wait_for(client.recv(), timeout=2)
            assert isinstance(frame, (bytes, bytearray))

            characteristic_id = frame[0]
            assert characteristic_id in {
                gatt_codec.CHARACTERISTIC_HEART_RATE,
                gatt_codec.CHARACTERISTIC_STEP_COUNT,
                gatt_codec.CHARACTERISTIC_BATTERY_LEVEL,
                gatt_codec.CHARACTERISTIC_DEVICE_STATUS,
            }
            assert len(frame) <= gatt_codec.MTU
    finally:
        server.close()
        await server.wait_closed()


@pytest.mark.integration
async def test_control_point_set_playback_speed_round_trip():
    sink = MockBleReadingsSink()
    use_case = make_use_case(sink)

    server = await websockets.serve(sink.make_handler(use_case), "localhost", 8791)
    try:
        async with websockets.connect("ws://localhost:8791") as client:
            await asyncio.sleep(0.05)

            # Protobuf-encoded (proto/control.proto), not the old hand-rolled
            # [opcode][float] layout — mirrors what a real central (the SDK)
            # sends over real BLE.
            write = gatt_codec.encode_control_write(gatt_codec.OPCODE_SET_PLAYBACK_SPEED, multiplier=60.0)
            await client.send(write)

            # The connect-triggered DeviceStatus notification may arrive
            # before the control response — skip past it to find the
            # Control Point reply specifically.
            response = None
            for _ in range(5):
                frame = await asyncio.wait_for(client.recv(), timeout=2)
                if frame[0] == gatt_codec.CHARACTERISTIC_CONTROL_POINT:
                    response = frame
                    break
            assert response is not None, "no Control Point response received"
            resp = control_pb2.ControlResponse()
            resp.ParseFromString(response[1:])

            assert resp.opcode == gatt_codec.OPCODE_SET_PLAYBACK_SPEED
            assert resp.success is True
            assert "60" in resp.message
            assert use_case._clock._speed == 60.0
    finally:
        server.close()
        await server.wait_closed()
