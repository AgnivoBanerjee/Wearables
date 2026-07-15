import asyncio
import json

import pytest
import websockets

from adapters.clock import SystemClock
from adapters.websocket_sink import WebSocketReadingsSink
from application.sampling import SamplingUseCase
from domain.state_machine import ConnectionStateMachine
from domain.waveform import StepCadenceModel, WaveformGenerator


@pytest.mark.integration
async def test_client_receives_gatt_shaped_readings():
    sink = WebSocketReadingsSink()
    use_case = SamplingUseCase(
        device_id="sim-device-001",
        waveform=WaveformGenerator(seed=1),
        steps=StepCadenceModel(seed=1),
        state_machine=ConnectionStateMachine(),
        clock=SystemClock(),
        sink=sink,
        tick_seconds=0.05,
    )

    server = await websockets.serve(sink.make_handler(use_case), "localhost", 8790)
    try:
        async with websockets.connect("ws://localhost:8790") as client:
            await asyncio.sleep(0.05)  # let the server-side handler register the client
            await use_case.tick()
            message = json.loads(await asyncio.wait_for(client.recv(), timeout=2))
            assert message["device_id"] == "sim-device-001"
            assert message["characteristic"] in {"heart_rate", "step_count", "battery_level"}
            assert "ts" in message
    finally:
        server.close()
        await server.wait_closed()
