/**
 * Transport port — the SDK's only seam to the outside world (docs/12 §2).
 * WearableClient never imports a concrete transport; adapters/ implements
 * this contract (MockTransport today, a real BleTransport later — same
 * public API on WearableClient either way, docs/12 §3).
 *
 * `onDisconnect` is one addition beyond docs/12 §2's four-method summary:
 * a socket can drop with no GATT notification to explain it, so
 * WearableClient needs a distinct channel to learn that, separate from
 * decoded readings (which arrive via onNotification).
 *
 * @typedef {Object} Transport
 * @property {(deviceId: string) => Promise<void>} connect
 * @property {() => Promise<void>} disconnect
 * @property {(bytes: Uint8Array) => Promise<void>} write
 * @property {(callback: (bytes: Uint8Array) => void) => void} onNotification
 * @property {(callback: () => void) => void} onDisconnect
 */

export {}
