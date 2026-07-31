"""Mock-BLE adapter implementing application.ports.ReadingsSink.

Owns the set of connected clients, the connection-accept loop, and the
Control Point request/response path — all transport concerns, since the
sampling use case only ever calls `publish`/`handle_control`, with no idea
a socket exists. Frames are binary (docs/03 §4), not JSON — see
gatt_codec.py for the wire format this adapter serializes to/from.
"""
from __future__ import annotations

import logging

import websockets

from adapters import gatt_codec
from application.ports import ConnectionEvents, Reading

logger = logging.getLogger(__name__)


class MockBleReadingsSink:
    def __init__(self) -> None:
        self._clients: set = set()

    async def publish(self, reading: Reading) -> None:
        if not self._clients:
            return
        frame = gatt_codec.encode_reading(reading)
        stale = set()
        # Snapshot before iterating: `await client.send()` yields control,
        # and a concurrent connect/disconnect handler mutating
        # self._clients mid-iteration raises "Set changed size during
        # iteration" — caught via live verification, not a test.
        for client in list(self._clients):
            try:
                await client.send(frame)
            except websockets.ConnectionClosed:
                stale.add(client)
        self._clients -= stale

    def make_handler(self, use_case: ConnectionEvents):
        async def handler(websocket) -> None:
            self._clients.add(websocket)
            # Called for every new client, not just the first: each joiner
            # needs its own status broadcast to learn the device is
            # connected, even if a session is already streaming (see
            # SamplingUseCase.on_client_connected's guard against
            # re-transitioning an already-STREAMING state machine).
            await use_case.on_client_connected()
            logger.info("client connected (%d total)", len(self._clients))
            try:
                async for message in websocket:
                    await self._handle_inbound(websocket, use_case, message)
            finally:
                self._clients.discard(websocket)
                if not self._clients:
                    await use_case.on_client_disconnected()
                logger.info("client disconnected (%d remaining)", len(self._clients))

        return handler

    async def _handle_inbound(self, websocket, use_case: ConnectionEvents, message) -> None:
        if not isinstance(message, (bytes, bytearray)) or len(message) < 1:
            return
        characteristic_id, protobuf_payload = message[0], message[1:]
        if characteristic_id != gatt_codec.CHARACTERISTIC_CONTROL_POINT:
            return  # only the Control Point accepts writes

        try:
            # decode_control_write now returns (opcode, command), not just
            # command — the wire no longer starts with a raw opcode byte
            # this function could read off itself (protobuf.proto), so
            # the opcode has to come back from the decoder, which is the
            # only thing that actually parsed which oneof field was set.
            opcode, command = gatt_codec.decode_control_write(protobuf_payload)
        except gatt_codec.MalformedControlWriteError as exc:
            logger.warning("malformed control write: %s", exc)
            return

        result = await use_case.handle_control(command)
        response = gatt_codec.encode_control_response(opcode, result)
        try:
            await websocket.send(response)
        except websockets.ConnectionClosed:
            pass
