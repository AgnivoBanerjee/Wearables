"""Composition root — the only file that imports every concrete adapter
and wires them into the sampling use case. Run with:

    python -m delivery.cli [--device-id ID] [--playback-speed N] [--seed N] [--port N]
"""
from __future__ import annotations

import argparse
import asyncio
import logging

import websockets

from adapters.clock import CompressedClock, SystemClock
from adapters.websocket_sink import WebSocketReadingsSink
from application.sampling import SamplingUseCase
from domain.state_machine import ConnectionStateMachine
from domain.waveform import StepCadenceModel, WaveformGenerator


def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Wearable firmware simulator")
    parser.add_argument("--device-id", default="sim-device-001")
    parser.add_argument("--playback-speed", type=float, default=1.0)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--port", type=int, default=8765)
    return parser.parse_args(argv)


async def run(args: argparse.Namespace) -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    clock = SystemClock() if args.playback_speed == 1.0 else CompressedClock(args.playback_speed)
    waveform = WaveformGenerator(seed=args.seed)
    steps = StepCadenceModel(seed=args.seed)
    state_machine = ConnectionStateMachine()
    sink = WebSocketReadingsSink()
    use_case = SamplingUseCase(
        device_id=args.device_id,
        waveform=waveform,
        steps=steps,
        state_machine=state_machine,
        clock=clock,
        sink=sink,
    )

    server = await websockets.serve(sink.make_handler(use_case), "localhost", args.port)
    logging.info(
        "device %s streaming on ws://localhost:%d (playback speed %.1fx)",
        args.device_id,
        args.port,
        args.playback_speed,
    )

    async with server:
        await use_case.run_forever()


def main() -> None:
    args = parse_args()
    asyncio.run(run(args))


if __name__ == "__main__":
    main()
