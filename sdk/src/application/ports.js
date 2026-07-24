/**
 * Transport port — the SDK's only seam to the outside world (docs/12 §2).
 * WearableClient never imports a concrete transport; adapters/ implements
 * this contract (MockTransport today, a real BleTransport later — same
 * public API on WearableClient either way, docs/12 §3).
 *
 * `write`/`onNotification` exchange decoded shapes (domain/models.js),
 * not raw bytes — the adapter owns all wire-format knowledge, encoding a
 * ControlCommand before sending and decoding a notification before
 * handing it back. This mirrors firmware-simulator's mock_ble_sink.py,
 * which decodes a Control Point write before ever calling into the use
 * case — application never touches a byte on either side.
 *
 * `onDisconnect` is one addition beyond docs/12 §2's four-method summary:
 * a socket can drop with no GATT notification to explain it, so
 * WearableClient needs a distinct channel to learn that, separate from
 * decoded readings (which arrive via onNotification).
 *
 * @typedef {Object} ControlCommand
 * @property {string} name
 * @property {Object} [params]
 *
 * @typedef {Object} Transport
 * @property {(deviceId: string) => Promise<void>} connect
 * @property {() => Promise<void>} disconnect
 * @property {(command: ControlCommand) => Promise<void>} write
 * @property {(callback: (reading: Object) => void) => void} onNotification
 * @property {(callback: () => void) => void} onDisconnect
 */

export {}
