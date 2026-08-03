import { describe, expect, it, vi, beforeEach } from 'vitest'

// react-native-ble-manager is a native module with no meaning outside a real
// RN runtime — mocked here the same way a real native-module dependency
// would be mocked in any RN test suite, since this environment can only
// verify BleTransportNative.js's own logic (event filtering, frame
// synthesis, control-write framing), not react-native-ble-manager's real
// native BLE behavior.
//
// Unlike react-native-ble-plx (a constructor returning per-instance mock
// methods), react-native-ble-manager's default export IS the singleton --
// mocked directly as a plain object of vi.fn()s plus a tiny in-mock event
// bus, since the real module's onX() methods return {remove} subscriptions
// backed by React Native's own NativeEventEmitter (out of scope to mock
// faithfully here -- only the subscribe/fire/remove contract matters).
const listeners = { discover: [], stopScan: [], disconnect: [], value: [] }

function makeSubscription(list, fn) {
  list.push(fn)
  return { remove: vi.fn(() => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1) }) }
}

const mockPeripheral = { id: 'device-123', name: 'sim-device-001' }

const BleManager = {
  start: vi.fn(async () => {}),
  scan: vi.fn(async () => {}),
  stopScan: vi.fn(async () => {}),
  connect: vi.fn(async () => {}),
  disconnect: vi.fn(async () => {}),
  retrieveServices: vi.fn(async () => {}),
  startNotification: vi.fn(async () => {}),
  // status_code(u8)=3 (STREAMING) + seq LE(0x0000) -- the device-status
  // read-fallback's realistic response shape (connect()'s own comment
  // explains why this read exists at all: firmware-esp32 fires this
  // exact notification once, before subscription, so it's always missed).
  read: vi.fn(async () => [0x03, 0x00, 0x00]),
  writeWithoutResponse: vi.fn(async () => {}),
  onDiscoverPeripheral: vi.fn((fn) => makeSubscription(listeners.discover, fn)),
  onStopScan: vi.fn((fn) => makeSubscription(listeners.stopScan, fn)),
  onDisconnectPeripheral: vi.fn((fn) => makeSubscription(listeners.disconnect, fn)),
  onDidUpdateValueForCharacteristic: vi.fn((fn) => makeSubscription(listeners.value, fn)),
}

vi.mock('react-native-ble-manager', () => ({ default: BleManager }))

const { createBleTransportNative } = await import('../src/adapters/BleTransportNative.js')
const { HEART_RATE_SERVICE, HEART_RATE_MEASUREMENT, BATTERY_SERVICE, WEARABLE_ACTIVITY_SERVICE, CONTROL_POINT_CHARACTERISTIC } =
  await import('../src/adapters/bleUuids.js')
const { wearable } = await import('../src/adapters/control.pb.js')
const { ControlCommand, ActivityMode } = wearable.control

function fireDiscover(peripheral) {
  listeners.discover.slice().forEach((fn) => fn(peripheral))
}
function fireStopScan() {
  listeners.stopScan.slice().forEach((fn) => fn())
}
function fireValue(event) {
  listeners.value.slice().forEach((fn) => fn(event))
}

// scan() resolves once BleManager.scan() has actually been awaited by
// connect() -- since scanForDevice() registers its listeners synchronously
// before calling scan(), a real scan-result callback is always safe to
// fire right after this resolves.
async function waitForScanStart() {
  await waitForScanCallCount(1)
}

// Generalizes waitForScanStart to any call number, so a test can drive
// connect()'s scan-retry loop (SCAN_ATTEMPTS in BleTransportNative.js)
// attempt by attempt, firing a fresh stopScan for each one.
async function waitForScanCallCount(n) {
  const deadline = Date.now() + 5000
  while (BleManager.scan.mock.calls.length < n) {
    if (Date.now() > deadline) throw new Error(`scan() never reached call #${n}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

describe('createBleTransportNative', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listeners.discover.length = 0
    listeners.stopScan.length = 0
    listeners.disconnect.length = 0
    listeners.value.length = 0
  })

  async function connectToMockDevice(transport) {
    const connectPromise = transport.connect('sim-device-001')
    await waitForScanStart()
    // Simulate a scan result for a different device, then the real one --
    // proves the name filter actually discriminates, not just accepts the
    // first hit.
    fireDiscover({ id: 'someone-elses-watch-id', name: 'someone-elses-watch' })
    fireDiscover(mockPeripheral)
    await connectPromise
  }

  it(
    'scans, matches by name, connects, and subscribes to all five characteristics',
    async () => {
      const transport = createBleTransportNative()
      await connectToMockDevice(transport)

      expect(BleManager.connect).toHaveBeenCalledWith('device-123')
      // Scoped to only the three services this app reads -- an unfiltered
      // call (no second argument) was measured live as the dominant cost
      // in a slow real-device connect (~5s of a ~7s total), since it makes
      // CoreBluetooth enumerate every service/characteristic/descriptor on
      // the peripheral, including ones this app never touches.
      expect(BleManager.retrieveServices).toHaveBeenCalledWith('device-123', [
        HEART_RATE_SERVICE,
        BATTERY_SERVICE,
        WEARABLE_ACTIVITY_SERVICE,
      ])
      expect(BleManager.startNotification).toHaveBeenCalledTimes(5)
    },
    10000,
  )

  it(
    'reads the device-status characteristic once after subscribing, as a fallback for the notification firmware-esp32 fires before subscription completes',
    async () => {
      const transport = createBleTransportNative()
      const received = []
      transport.onNotification((reading) => received.push(reading))
      await connectToMockDevice(transport)

      expect(BleManager.read).toHaveBeenCalledWith('device-123', WEARABLE_ACTIVITY_SERVICE, expect.any(String))
      expect(received).toHaveLength(1)
      expect(received[0]).toMatchObject({ type: 'statusChange', status: 'STREAMING' })
    },
    10000,
  )

  it(
    'stops scanning once the target device is found, ignoring a still-open scan window',
    async () => {
      const transport = createBleTransportNative()
      await connectToMockDevice(transport)

      expect(BleManager.stopScan).toHaveBeenCalled()
    },
    10000,
  )

  it(
    'retries the scan a few times, then times out only if every attempt closes with no match',
    async () => {
      // A single missed scan window is common enough on real hardware
      // (see BleTransportNative.js's SCAN_ATTEMPTS comment) that connect()
      // retries a few times before giving up — drive all of them here,
      // each with its own fresh stopScan, rather than asserting on the
      // very first attempt alone.
      const transport = createBleTransportNative()
      const connectPromise = transport.connect('sim-device-001')

      for (let attempt = 1; attempt <= 3; attempt++) {
        await waitForScanCallCount(attempt)
        fireStopScan()
      }

      await expect(connectPromise).rejects.toThrow(/no advertisement/)
      expect(BleManager.scan).toHaveBeenCalledTimes(3)
    },
    10000,
  )

  it(
    'decodes an incoming notification through the same frame shape protocol.js expects, filtered to our own peripheral',
    async () => {
      const transport = createBleTransportNative()
      const received = []
      transport.onNotification((reading) => received.push(reading))
      await connectToMockDevice(transport)

      // flags(0x00) + value(74) + seq LE(0x0001) -- matches protocol.js's decodeHeartRate layout.
      fireValue({
        peripheral: 'device-123',
        service: HEART_RATE_SERVICE,
        characteristic: HEART_RATE_MEASUREMENT,
        value: [0x00, 74, 0x01, 0x00],
      })
      // A value for some other peripheral must be ignored, not decoded.
      fireValue({
        peripheral: 'someone-elses-watch-id',
        service: HEART_RATE_SERVICE,
        characteristic: HEART_RATE_MEASUREMENT,
        value: [0x00, 200, 0x01, 0x00],
      })

      // connectToMockDevice() itself already produces one statusChange
      // reading via the device-status read-fallback (see the dedicated test
      // for that behavior) -- filtered out here since this test is only
      // about heart-rate decoding and peripheral filtering.
      const heartRateReadings = received.filter((r) => r.type === 'heartRate')
      expect(heartRateReadings).toHaveLength(1)
      expect(heartRateReadings[0]).toMatchObject({ type: 'heartRate', bpm: 74 })
    },
    10000,
  )

  it(
    'matches standard Bluetooth-SIG characteristics even when reported in short 4-hex-char form (iOS CoreBluetooth quirk)',
    async () => {
      // Real bug caught live on a physical iPhone: react-native-ble-manager's
      // iOS bridge reports characteristic/service UUIDs via CBUUID's own
      // .uuidString, which returns the SHORT form ("2a37") for Bluetooth-
      // SIG-assigned 16-bit UUIDs (Heart Rate, Battery) but the full 128-bit
      // form for custom/vendor UUIDs (Step Count, Device Status) -- so heart
      // rate and battery notifications arrived from the firmware but were
      // silently dropped by a lookup keyed only on the full 128-bit form,
      // while step count (a vendor UUID) matched and worked fine. This test
      // fires short-form events for both standard characteristics this
      // project uses and asserts they decode correctly.
      const transport = createBleTransportNative()
      const received = []
      transport.onNotification((reading) => received.push(reading))
      await connectToMockDevice(transport)

      fireValue({
        peripheral: 'device-123',
        service: '180d',
        characteristic: '2a37',
        value: [0x00, 74, 0x01, 0x00],
      })
      fireValue({
        peripheral: 'device-123',
        service: '180f',
        characteristic: '2a19',
        value: [82, 0x01, 0x00],
      })

      const relevant = received.filter((r) => r.type === 'heartRate' || r.type === 'batteryLevel')
      expect(relevant).toHaveLength(2)
      expect(relevant.find((r) => r.type === 'heartRate')).toMatchObject({ bpm: 74 })
      expect(relevant.find((r) => r.type === 'batteryLevel')).toMatchObject({ percent: 82 })
    },
    10000,
  )

  it(
    'write() sends a plain number[] payload with no leading characteristic-id byte',
    async () => {
      const transport = createBleTransportNative()
      await connectToMockDevice(transport)

      await transport.write({ name: 'setActivityMode', params: { mode: 'workout' } })

      expect(BleManager.writeWithoutResponse).toHaveBeenCalledTimes(1)
      const [peripheralId, serviceUUID, charUUID, payload] = BleManager.writeWithoutResponse.mock.calls[0]
      expect(peripheralId).toBe('device-123')
      expect(serviceUUID).toBe(WEARABLE_ACTIVITY_SERVICE)
      expect(charUUID).toBe(CONTROL_POINT_CHARACTERISTIC)
      // Protobuf-encoded ControlCommand (proto/control.proto), not a
      // hand-rolled [opcode][mode] byte pair -- decode it back to
      // confirm both the right oneof was set AND that no leading
      // characteristic-id byte snuck in (real BLE addresses the
      // characteristic by handle, never by a payload byte; see
      // protocol.js's header comment).
      const cmd = ControlCommand.decode(new Uint8Array(payload))
      expect(cmd.command).toBe('setActivityMode')
      expect(cmd.setActivityMode.mode).toBe(ActivityMode.WORKOUT)
    },
    10000,
  )

  it('write() rejects when not connected', async () => {
    const transport = createBleTransportNative()
    await expect(transport.write({ name: 'requestSync' })).rejects.toThrow('not connected')
  })

  it(
    'disconnect() removes subscriptions and disconnects the peripheral',
    async () => {
      const transport = createBleTransportNative()
      await connectToMockDevice(transport)

      await transport.disconnect()

      expect(BleManager.disconnect).toHaveBeenCalledWith('device-123')
      expect(listeners.disconnect).toHaveLength(0)
      expect(listeners.value).toHaveLength(0)
    },
    10000,
  )

  it(
    'onDisconnect callback fires only for our own peripheral',
    async () => {
      const transport = createBleTransportNative()
      let disconnected = false
      transport.onDisconnect(() => { disconnected = true })
      await connectToMockDevice(transport)

      listeners.disconnect.slice().forEach((fn) => fn({ peripheral: 'someone-elses-watch-id' }))
      expect(disconnected).toBe(false)

      listeners.disconnect.slice().forEach((fn) => fn({ peripheral: 'device-123' }))
      expect(disconnected).toBe(true)
    },
    10000,
  )
})
