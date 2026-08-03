/**
 * BleTransportNative — implements the Transport port (../application/ports.js)
 * over react-native-ble-manager, for companion-app-native. The one real
 * Transport implementation left in this SDK: a mock WebSocket transport
 * and a Web Bluetooth transport adapter both existed during M1-M3's
 * mocked-chain era and were removed once this one was verified
 * against real hardware — see the journey log's 2026-07-31 compaction
 * pass entry.
 *
 * NOT exported from ./index.js's shared barrel, on purpose: react-native-
 * ble-manager is a native module with no meaning outside a real React
 * Native runtime, and companion-app (the plain web app) also depends on
 * this SDK. If this file were re-exported from the barrel, companion-app's
 * Vite dev server would have to resolve react-native-ble-manager just to
 * load @wearables-poc/sdk at all, even though it never calls this adapter
 * — ESM imports are resolved statically, so an unused export still has to
 * resolve. Consumed instead via package.json's dedicated subpath export
 * (@wearables-poc/sdk/src/adapters/BleTransportNative.js), imported only
 * from companion-app-native's own composition root.
 *
 * Replaces an earlier version built on react-native-ble-plx (2026-07-30):
 * that library has no `codegenConfig` at all, meaning it relies entirely
 * on React Native's New Architecture backward-compatibility interop layer
 * — which handles promise-based calls fine, but its legacy RCTEventEmitter
 * -based event delivery turned out to be completely non-functional under
 * this app's Bridgeless configuration, verified live on a real iPhone:
 * state-change and scan-result events never arrived, across many attempts
 * and several different workarounds (polling, bridge warm-ups, scan
 * retries — see git history on this file for the full trail). react-
 * native-ble-manager declares a real `codegenConfig` (a genuine TurboModule
 * spec, `BleManagerSpec`), which is the actual fix — not a workaround.
 *
 * Written against react-native-ble-manager's documented API and the
 * exact byte layout/UUIDs flashed onto the ESP32
 * (adapters/ble_gatt_profile.c) — since verified live against the
 * physical hardware (see the journey log's 2026-07-31 entries).
 */
import BleManager from 'react-native-ble-manager'
import {
  decode,
  encodeSetPlaybackSpeed,
  encodeRequestSync,
  encodeOtaStub,
  encodeSetActivityMode,
  CHARACTERISTIC_HEART_RATE,
  CHARACTERISTIC_BATTERY_LEVEL,
  CHARACTERISTIC_STEP_COUNT,
  CHARACTERISTIC_DEVICE_STATUS,
  CHARACTERISTIC_CONTROL_POINT,
} from './protocol.js'
import {
  HEART_RATE_SERVICE,
  HEART_RATE_MEASUREMENT,
  BATTERY_SERVICE,
  BATTERY_LEVEL,
  WEARABLE_ACTIVITY_SERVICE,
  STEP_COUNT_CHARACTERISTIC,
  DEVICE_STATUS_CHARACTERISTIC,
  CONTROL_POINT_CHARACTERISTIC,
} from './bleUuids.js'
import { ConnectionError, TimeoutError } from '../errors.js'

// Real BLE connect + scan + service discovery is a multi-step radio
// negotiation, generous on purpose: on a first-ever launch this can also
// be blocked on the user answering iOS's Bluetooth permission dialog, a
// human-timescale wait a gesture-driven Web Bluetooth prompt (the
// since-removed Web Bluetooth adapter's approach) never had to budget for.
// Raised from 15000 (2026-08-03): live testing repeatedly hit real,
// transient single-scan misses (a whole SCAN_SECONDS window with zero
// onDiscoverPeripheral events at all, not just a name mismatch — root
// causes varied: iOS Low Power Mode, a stale native BLE stack after many
// connect cycles, and at least one unexplained one-off) plus retrieveServices()
// + subscribe alone observed taking ~11-15s on a slow connection. A single
// 15s ceiling left no room for a scan retry AND a slow-but-real GATT
// sequence; 40s comfortably covers SCAN_ATTEMPTS's worst case plus that.
const CONNECT_TIMEOUT_MS = 40000
const SCAN_SECONDS = 6
// A single missed scan window is common enough in practice (see above)
// that treating it as a hard failure was the wrong default — most of the
// time, scanning again immediately succeeds. Retrying here, inside the
// SDK's own connect(), means every consumer (this app, any future one)
// gets this resilience for free rather than each having to build its own
// retry-on-"disconnected" loop around a flaky single attempt.
const SCAN_ATTEMPTS = 3

const CONTROL_ENCODERS = {
  setPlaybackSpeed: (params) => encodeSetPlaybackSpeed(params.multiplier),
  requestSync: () => encodeRequestSync(),
  otaStub: (params) => encodeOtaStub(params.version),
  setActivityMode: (params) => encodeSetActivityMode(params.mode),
}

// react-native-ble-manager exchanges characteristic values as plain
// number[] arrays (already decoded from whatever the native side used
// internally) — no base64 codec needed here, unlike the react-native-
// ble-plx version this replaced.
function toFrame(characteristicId, valueBytes) {
  const bytes = new Uint8Array(1 + valueBytes.length)
  bytes[0] = characteristicId
  bytes.set(valueBytes, 1)
  return bytes
}

// react-native-ble-manager's docs say not to call start() more than once
// per app lifetime — same "one instance for the app's lifetime" rule
// react-native-ble-plx had for its manager object, just expressed as an
// idempotent init call instead of a constructor here. A module-level
// guard, shared by every createBleTransportNative() call, same reasoning
// as the earlier BleManager singleton fix.
let started = false
async function ensureStarted(onDebug) {
  if (started) return
  await BleManager.start({ showAlert: false })
  started = true
  onDebug('BleManager.start() completed')
}

// react-native-ble-manager has no built-in "scan for this name" filter —
// it scans broadly via a single global onDiscoverPeripheral event, and
// this function's own listener checks each result itself, matching the
// complete local name firmware-esp32/main.c advertises (DEVICE_NAME,
// currently "sim-device-001"). Bounded to SCAN_SECONDS by the library's
// own scan-duration option — no manual timeout/retry loop needed here,
// unlike the react-native-ble-plx version this replaced.
function scanForDevice(deviceId, onDebug) {
  return new Promise((resolve, reject) => {
    let settled = false
    const discoverSub = BleManager.onDiscoverPeripheral((peripheral) => {
      // Logs every advertisement seen, matched or not — the only way to
      // tell "our device never advertises" from "it advertises under a
      // name we're not expecting" apart from a generic timeout.
      onDebug(`scan result: name=${JSON.stringify(peripheral?.name)} id=${peripheral?.id}`)
      if (settled || peripheral?.name !== deviceId) return
      settled = true
      discoverSub.remove()
      stopScanSub.remove()
      BleManager.stopScan().catch(() => {})
      onDebug('matched target device, stopping scan')
      resolve(peripheral)
    })
    const stopScanSub = BleManager.onStopScan(() => {
      if (settled) return
      settled = true
      discoverSub.remove()
      stopScanSub.remove()
      onDebug(`scan window closed (${SCAN_SECONDS}s) with no match`)
      resolve(null)
    })

    onDebug(`scan starting, looking for name: ${JSON.stringify(deviceId)}`)
    // scan() takes a single options object in this version of the library
    // (not the older library-era positional (uuids, seconds, allowDuplicates)
    // form) -- calling it with positional args was a real crash caught live
    // on a physical device: the native Swift layer tried keyed access on
    // what it received as a plain array, raising an uncaught
    // NSInvalidArgumentException ("__swift_objectForKeyedSubscript:").
    BleManager.scan({ serviceUUIDs: [], seconds: SCAN_SECONDS, allowDuplicates: false }).catch((err) => {
      if (settled) return
      settled = true
      discoverSub.remove()
      stopScanSub.remove()
      onDebug(`scan() itself rejected: ${err?.message ?? err}`)
      reject(err instanceof Error ? err : new ConnectionError(String(err)))
    })
  })
}

const CHARACTERISTIC_IDS_BY_UUID = {
  [HEART_RATE_MEASUREMENT.toLowerCase()]: CHARACTERISTIC_HEART_RATE,
  [BATTERY_LEVEL.toLowerCase()]: CHARACTERISTIC_BATTERY_LEVEL,
  [STEP_COUNT_CHARACTERISTIC.toLowerCase()]: CHARACTERISTIC_STEP_COUNT,
  [DEVICE_STATUS_CHARACTERISTIC.toLowerCase()]: CHARACTERISTIC_DEVICE_STATUS,
  [CONTROL_POINT_CHARACTERISTIC.toLowerCase()]: CHARACTERISTIC_CONTROL_POINT,
}

// Real bug, caught live on a physical iPhone: heart rate and battery
// notifications arrived from the firmware (confirmed via the ESP32's own
// serial log — steady, uninterrupted notify calls) but never updated the
// UI, while step count worked fine. Root cause, found by reading react-
// native-ble-manager's iOS native source (Helper.swift/SwiftBleManager.swift):
// every event's `characteristic`/`service` field is
// `characteristic.uuid.uuidString.lowercased()`, with no normalization.
// CoreBluetooth's CBUUID.uuidString returns the SHORT 4-hex-char form for
// Bluetooth-SIG-assigned 16-bit UUIDs (Heart Rate Measurement 0x2A37 comes
// back as "2a37", not the expanded Base UUID string) but the FULL 128-bit
// form for custom/vendor UUIDs — which is exactly why Heart Rate and
// Battery (both SIG-standard) silently failed the lookup below while Step
// Count and Device Status (both this project's own vendor UUIDs) matched
// fine. Android's BluetoothGattCharacteristic.getUuid().toString() always
// returns the full 128-bit form regardless, so this is an iOS-only quirk —
// expanding here is a no-op for an already-full UUID, safe on both
// platforms. The Bluetooth Base UUID substitution (0000xxxx-0000-1000-
// 8000-00805f9b34fb) is the standard, spec-defined expansion, not a guess.
const BLUETOOTH_BASE_UUID_SUFFIX = '-0000-1000-8000-00805f9b34fb'
function normalizeUuid(uuid) {
  const lower = uuid?.toLowerCase() ?? ''
  return lower.length === 4 ? `0000${lower}${BLUETOOTH_BASE_UUID_SUFFIX}` : lower
}

const NOTIFY_TARGETS = [
  [HEART_RATE_SERVICE, HEART_RATE_MEASUREMENT],
  [BATTERY_SERVICE, BATTERY_LEVEL],
  [WEARABLE_ACTIVITY_SERVICE, STEP_COUNT_CHARACTERISTIC],
  [WEARABLE_ACTIVITY_SERVICE, DEVICE_STATUS_CHARACTERISTIC],
  [WEARABLE_ACTIVITY_SERVICE, CONTROL_POINT_CHARACTERISTIC],
]

/**
 * onDebug is an optional (message: string) => void sink for diagnostic
 * visibility — added while debugging a live device where neither Metro's
 * remote console nor the device's native syslog surfaced any JS console
 * output at all (a real, unresolved gap in this environment's tooling,
 * not something to route around silently). Entirely optional: the
 * Transport port itself doesn't have a debug channel, so this is
 * additive-only and never required by a caller.
 * @returns {import('../application/ports').Transport}
 */
export function createBleTransportNative(onDebug = () => {}) {
  let peripheralId = null
  let notificationCallback = null
  let disconnectCallback = null
  let subscriptions = []

  // Unlike react-native-ble-plx's per-characteristic monitor callbacks,
  // react-native-ble-manager delivers ALL characteristic updates — for
  // every peripheral, every service — through one shared event. This
  // listener filters to our own peripheralId and maps the UUID back to
  // the characteristic-ID byte protocol.js's decode() expects.
  function onCharacteristicValue(event) {
    if (event.peripheral !== peripheralId || !notificationCallback) return
    const characteristicId = CHARACTERISTIC_IDS_BY_UUID[normalizeUuid(event.characteristic)]
    if (characteristicId === undefined) return
    let reading
    try {
      reading = decode(toFrame(characteristicId, new Uint8Array(event.value)))
    } catch {
      return // malformed frame: dropped, same as the other two transports do for a lost packet
    }
    notificationCallback(reading)
  }

  return {
    async connect(deviceId) {
      const connectPromise = (async () => {
        await ensureStarted(onDebug)

        onDebug('scanning...')
        let peripheral = null
        for (let attempt = 1; attempt <= SCAN_ATTEMPTS && !peripheral; attempt++) {
          if (attempt > 1) onDebug(`no match yet, scan attempt ${attempt}/${SCAN_ATTEMPTS}`)
          peripheral = await scanForDevice(deviceId, onDebug)
        }
        if (!peripheral) {
          throw new TimeoutError(
            `no advertisement from ${deviceId} after ${SCAN_ATTEMPTS} scan attempts (${SCAN_ATTEMPTS * SCAN_SECONDS}s total)`,
          )
        }
        peripheralId = peripheral.id
        onDebug(`found peripheral id=${peripheralId}`)

        await BleManager.connect(peripheralId)
        onDebug('connect() resolved')

        subscriptions.push(
          BleManager.onDisconnectPeripheral((event) => {
            if (event.peripheral !== peripheralId) return
            onDebug('onDisconnectPeripheral fired')
            if (disconnectCallback) disconnectCallback()
          }),
        )
        subscriptions.push(BleManager.onDidUpdateValueForCharacteristic(onCharacteristicValue))

        // Real bottleneck caught live: an unfiltered retrieveServices()
        // (no serviceUUIDs argument) makes CoreBluetooth enumerate every
        // service/characteristic/descriptor on the peripheral — including
        // the standard Generic Access/Generic Attribute services NimBLE
        // always exposes, which this app never uses — and measured at
        // ~5 of a ~7-second total connect time on a real device. Scoping
        // discovery to only the three services this app actually reads
        // cuts that dramatically; "serviceUUIDs" is respected on iOS
        // (react-native-ble-manager's own docs: "[iOS only] Optional
        // filter of services to retrieve" — a no-op on Android, which
        // always discovers everything regardless).
        await BleManager.retrieveServices(peripheralId, [HEART_RATE_SERVICE, BATTERY_SERVICE, WEARABLE_ACTIVITY_SERVICE])
        onDebug('retrieveServices() resolved')

        // Second real fix: these five startNotification() calls were
        // previously awaited one at a time in a for-loop, forcing five
        // sequential BLE round trips (CCCD write + acknowledgement each)
        // where nothing actually depends on ordering — issuing them
        // concurrently lets the underlying stack pipeline them instead.
        await Promise.all(
          NOTIFY_TARGETS.map(([serviceUUID, characteristicUUID]) =>
            BleManager.startNotification(peripheralId, serviceUUID, characteristicUUID),
          ),
        )
        onDebug('all 5 characteristics subscribed')
      })()

      // Real race confirmed live on real hardware: firmware-esp32's
      // sampling.c emits the device-status STREAMING notification exactly
      // once, synchronously on BLE_GAP_EVENT_CONNECT — before this app's
      // own startNotification() above has enabled that characteristic's
      // CCCD, so NimBLE silently drops it (no error either side). The
      // firmware's own access_device_status GATT read handler
      // (ble_gatt_profile.c) exists as the documented fallback for exactly
      // this: read the characteristic's current value once, right after
      // subscribing, instead of only ever waiting on a notification that
      // already fired before we could hear it.
      //
      // Deliberately NOT awaited as part of connectPromise: this read is
      // only needed to correct the connection-status pill (HR/step
      // notifications already flow without it), so it shouldn't add its
      // own round trip to how long the user waits for "Connected" — it
      // runs in the background and updates the pill a moment later
      // instead. onCharacteristicValue's own peripheralId check makes
      // this safe even if disconnect() has already run by the time it
      // resolves.
      const readDeviceStatusFallback = async () => {
        try {
          await connectPromise
          const value = await BleManager.read(peripheralId, WEARABLE_ACTIVITY_SERVICE, DEVICE_STATUS_CHARACTERISTIC)
          onCharacteristicValue({ peripheral: peripheralId, service: WEARABLE_ACTIVITY_SERVICE, characteristic: DEVICE_STATUS_CHARACTERISTIC, value })
          onDebug(`device status read fallback: ${JSON.stringify(value)}`)
        } catch (err) {
          onDebug(`device status read fallback failed: ${err?.message ?? err}`)
        }
      }
      readDeviceStatusFallback()

      // Real bug caught in the react-native-ble-plx version this file
      // replaced: a timeout timer left running after a successful connect
      // is a genuine resource leak (and caused real cross-test
      // interference in this file's own test suite) — always clear it.
      let timeoutId
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          BleManager.stopScan().catch(() => {})
          reject(new TimeoutError(`no connection to ${deviceId} within ${CONNECT_TIMEOUT_MS}ms`))
        }, CONNECT_TIMEOUT_MS)
      })
      try {
        await Promise.race([connectPromise, timeout])
      } finally {
        clearTimeout(timeoutId)
      }
    },

    async disconnect() {
      subscriptions.forEach((subscription) => subscription.remove())
      subscriptions = []
      if (peripheralId) {
        await BleManager.disconnect(peripheralId).catch(() => {})
        peripheralId = null
      }
    },

    async write(command) {
      if (!peripheralId) throw new ConnectionError('not connected')
      const encode = CONTROL_ENCODERS[command.name]
      if (!encode) throw new Error(`unknown control command: ${command.name}`)
      // encode() still frames the payload with a leading characteristic-ID
      // byte (protocol.js is shared wire-format code); strip it back off
      // before writing — real BLE addresses the Control Point
      // characteristic directly by its GATT handle, not a leading
      // payload byte.
      const framed = encode(command.params ?? {})
      const payload = Array.from(framed.slice(1))
      await BleManager.writeWithoutResponse(peripheralId, WEARABLE_ACTIVITY_SERVICE, CONTROL_POINT_CHARACTERISTIC, payload)
    },

    onNotification(callback) {
      notificationCallback = callback
    },

    onDisconnect(callback) {
      disconnectCallback = callback
    },
  }
}
