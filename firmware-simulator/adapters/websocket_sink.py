"""WebSocket adapter implementing application.ports.ReadingsSink.

Owns the set of connected clients and the connection-accept loop, since
accepting sockets and broadcasting to them is a transport concern — the
sampling use case only ever calls `publish`, with no idea a socket exists.
"""
from __future__ import annotations

import json
import logging
from dataclasses import asdict

import websockets

from application.ports import Reading
from application.sampling import SamplingUseCase

logger = logging.getLogger(__name__)


def _serialize(reading: Reading) -> str:
    payload = asdict(reading)
    payload["ts"] = reading.ts.isoformat().replace("+00:00", "Z")
    return json.dumps(payload)


class WebSocketReadingsSink:
    def __init__(self) -> None:
        self._clients: set = set()

    async def publish(self, reading: Reading) -> None:
        if not self._clients:
            return
        message = _serialize(reading)
        stale = set()
        for client in self._clients:
            try:
                await client.send(message)
            except websockets.ConnectionClosed:
                stale.add(client)
        self._clients -= stale

    def make_handler(self, use_case: SamplingUseCase):
        async def handler(websocket) -> None:
            self._clients.add(websocket)
            if len(self._clients) == 1:
                use_case.on_client_connected()
            logger.info("client connected (%d total)", len(self._clients))
            try:
                async for _ in websocket:
                    pass  # v1 has no inbound control messages yet (docs/03 §6)
            finally:
                self._clients.discard(websocket)
                if not self._clients:
                    use_case.on_client_disconnected()
                logger.info("client disconnected (%d remaining)", len(self._clients))

        return handler
