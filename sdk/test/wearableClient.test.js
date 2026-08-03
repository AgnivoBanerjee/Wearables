import { describe, expect, it, vi } from 'vitest'
import { WearableClient } from '../src/application/WearableClient.js'
import { CHARACTERISTIC_CONTROL_POINT, CHARACTERISTIC_HEART_RATE, OPCODE_SET_PLAYBACK_SPEED, decode } from '../src/adapters/protocol.js'
import { wearable } from '../src/adapters/control.pb.js'
import { TimeoutError } from '../src/errors.js'

const { ControlResponse } = wearable.control

/** A fake Transport (../src/application/ports.js) — no real socket, so
 * WearableClient's orchestration can be tested in isolation. Per the port
 * contract, a Transport hands WearableClient decoded readings and takes
 * semantic ControlCommands, never raw bytes — this fake decodes test
 * fixtures itself (dropping malformed ones) to behave exactly like a
 * real Transport implementation would, so tests can still build fixtures
 * as raw wire frames without WearableClient ever seeing one. */
function createFakeTransport() {
  let notificationCallback = null
  let disconnectCallback = null
  const written = []
  const connectedWith = []

  const transport = {
    async connect(deviceId) {
      connectedWith.push(deviceId)
    },
    async disconnect() {},
    async write(command) {
      written.push(command)
    },
    onNotification(cb) {
      notificationCallback = cb
    },
    onDisconnect(cb) {
      disconnectCallback = cb
    },
  }

  return {
    transport,
    written,
    connectedWith,
    emitNotification: (bytes) => {
      let reading
      try {
        reading = decode(bytes)
      } catch {
        return // matches a real Transport: a malformed frame never reaches WearableClient
      }
      notificationCallback(reading)
    },
    emitDisconnect: () => disconnectCallback(),
  }
}

function heartRateFrame(bpm, seq) {
  return new Uint8Array([CHARACTERISTIC_HEART_RATE, 0, bpm, seq & 0xff, (seq >> 8) & 0xff])
}

// Protobuf-encoded (proto/control.proto), not the old hand-rolled
// [opcode][result][msg_len][msg_bytes] layout — mirrors what a real
// device (nanopb) independently encodes on the wire.
function controlResponseFrame(opcode, success, message) {
  const payload = ControlResponse.encode({ opcode, success, message }).finish()
  return new Uint8Array([CHARACTERISTIC_CONTROL_POINT, ...payload])
}

describe('WearableClient', () => {
  it('connects and disconnects via the injected transport', async () => {
    const fake = createFakeTransport()
    const client = new WearableClient({ transport: fake.transport })
    await client.connect('sim-device-001')
    expect(fake.connectedWith).toEqual(['sim-device-001'])
  })

  it('emits typed heartRate events with missedCount=0 for consecutive seq', () => {
    const fake = createFakeTransport()
    const client = new WearableClient({ transport: fake.transport })
    const received = []
    client.on('heartRate', (r) => received.push(r))

    fake.emitNotification(heartRateFrame(70, 0))
    fake.emitNotification(heartRateFrame(72, 1))

    expect(received.map((r) => r.bpm)).toEqual([70, 72])
    expect(received.map((r) => r.missedCount)).toEqual([0, 0])
  })

  it('reports missedCount when a seq gap is detected', () => {
    const fake = createFakeTransport()
    const client = new WearableClient({ transport: fake.transport })
    const received = []
    client.on('heartRate', (r) => received.push(r))

    fake.emitNotification(heartRateFrame(70, 0))
    fake.emitNotification(heartRateFrame(75, 3)) // skipped seq 1, 2

    expect(received[1].missedCount).toBe(2)
  })

  it('re-emits device status notifications as statusChange', () => {
    const fake = createFakeTransport()
    const client = new WearableClient({ transport: fake.transport })
    const statuses = []
    client.on('statusChange', (s) => statuses.push(s))

    fake.emitNotification(new Uint8Array([0x04, 3, 0, 0])) // STREAMING, seq 0

    expect(statuses).toEqual(['STREAMING'])
  })

  it('emits disconnected when the transport reports a lost connection — distinct from statusChange', () => {
    const fake = createFakeTransport()
    const client = new WearableClient({ transport: fake.transport })
    let disconnectedCount = 0
    const statuses = []
    client.on('disconnected', () => {
      disconnectedCount += 1
    })
    client.on('statusChange', (s) => statuses.push(s))

    fake.emitDisconnect()

    expect(disconnectedCount).toBe(1)
    expect(statuses).toEqual([])
  })

  it('resolves sendControl when a matching control response arrives', async () => {
    const fake = createFakeTransport()
    const client = new WearableClient({ transport: fake.transport })

    const resultPromise = client.sendControl('setPlaybackSpeed', { multiplier: 60 })
    fake.emitNotification(controlResponseFrame(OPCODE_SET_PLAYBACK_SPEED, true, 'speed=60x'))

    await expect(resultPromise).resolves.toEqual({
      type: 'controlResponse',
      opcode: OPCODE_SET_PLAYBACK_SPEED,
      success: true,
      message: 'speed=60x',
    })
  })

  it('rejects sendControl with TimeoutError if no response arrives', async () => {
    vi.useFakeTimers()
    try {
      const fake = createFakeTransport()
      const client = new WearableClient({ transport: fake.transport })

      const resultPromise = client.sendControl('requestSync')
      const assertion = expect(resultPromise).rejects.toThrow(TimeoutError)
      await vi.advanceTimersByTimeAsync(3001)
      await assertion
    } finally {
      vi.useRealTimers()
    }
  })

  it('silently drops a malformed notification instead of throwing', () => {
    const fake = createFakeTransport()
    const client = new WearableClient({ transport: fake.transport })
    const received = []
    client.on('heartRate', (r) => received.push(r))

    expect(() => fake.emitNotification(new Uint8Array([0xff]))).not.toThrow()
    expect(received).toEqual([])
  })
})
